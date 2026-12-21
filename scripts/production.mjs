#!/usr/bin/env node
// Production verification. Probes the live API, drives headless Chromium over
// CDP against the deployed page and live wishlist data, then exits non-zero
// if any check fails. Update EXPECTED_BUILD after every deployment.
// Usage: node scripts/production.mjs

import {spawn} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const EXPECTED_BUILD='c1d41d1d00'
const ORIGIN='https://bandcamp-wishlist-list.vercel.app'
const FAN='mxmilkiib'
const CHROME=process.env.CHROMIUM_BIN||'chromium'
const port=20000+Math.floor(Math.random()*20000)
const profile=mkdtempSync(join(tmpdir(),'wishcrate-production-'))
let browser,ws,nextId=0
const pending=new Map()
const exceptions=[]
const securityLogs=[]
let passed=0,failed=0

function check(name,condition,detail='') {
  if (condition) { passed++; console.log('ok -',name) }
  else { failed++; console.log('FAIL -',name,detail) }
}
function cleanup() {
  try { ws?.close() } catch {}
  if (browser) browser.kill('SIGKILL')
  try { rmSync(profile,{recursive:true,force:true}) } catch {}
}
process.on('SIGINT',()=>{cleanup();process.exit(2)})
process.on('uncaughtExceptionMonitor',cleanup)

// Live API probes first: production is public, no auth wall.
const first=await fetch(`${ORIGIN}/api/wishlist?name=${FAN}`).then(r=>r.json())
check('wishlist page one returns live releases',first.total>800&&first.items.length===20&&!!first.next,`total ${first.total} items ${first.items?.length}`)
check('wishlist items carry artwork and urls',first.items.every(item=>item.art&&item.url&&item.id&&item.title))
const second=await fetch(`${ORIGIN}/api/more?fan=${first.fan}&token=${first.next}`).then(r=>r.json())
check('pagination returns the next page',second.items?.length===100,`items ${second.items?.length}`)
// The fan's wishlist head moves: probe several items so one free release
// cannot masquerade as broken pricing.
const details=await Promise.all(first.items.slice(0,4).map(item=>
 fetch(`${ORIGIN}/api/details?url=${encodeURIComponent(item.url)}`).then(r=>r.json())))
check('release details carry tags and prices',details.every(d=>Array.isArray(d.tags)&&d.tags.length>=1)
 &&details.some(d=>d.price>0),details.map(d=>`tags ${d.tags?.length} price ${d.price}`).join(' | '))
const cacheProbe=await fetch(`${ORIGIN}/api/wishlist?name=${FAN}`)
const cacheHit=cacheProbe.headers.get('x-vercel-cache')
check('wishlist api answers from the edge cache',cacheHit==='HIT',`x-vercel-cache ${cacheHit}`)
const html=await fetch(ORIGIN).then(r=>r.text())
check('served html reports the expected build',html.includes(`Build ${EXPECTED_BUILD}`),html.match(/Build [0-9a-f]{10}/)?.[0])
const assetPaths=[...html.matchAll(/"\/(assets\/[a-z0-9.]+?\.(?:css|js|svg))(?:#\w+)?"/g)].map(match=>match[1])
check('html references four hashed assets',assetPaths.length===4,assetPaths.join(','))
let assetsValid=true
for (const path of assetPaths) {
  const response=await fetch(`${ORIGIN}/${path}`)
  const bytes=await response.arrayBuffer()
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  const digest=Array.from(new Uint8Array(hash).slice(0,8),byte=>byte.toString(16).padStart(2,'0')).join('')
  const immutable=(response.headers.get('cache-control')||'').includes('immutable')
  if (!response.ok||!path.includes('.'+digest+'.')||!immutable) {
    assetsValid=false
    console.log(`asset problem: ${path} status ${response.status} immutable ${immutable}`)
  }
}
check('all four assets match their content hashes and serve immutably',assetsValid)
const ogCheck=await fetch(`${ORIGIN}/og-image.png`)
check('og image serves',ogCheck.ok,`status ${ogCheck.status}`)

browser=spawn(CHROME,[
  '--headless=new','--no-first-run','--disable-session-crashed-bubble',
  '--hide-crash-restore-bubble','--disable-gpu',
  '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,'about:blank'
],{stdio:'ignore'})
{
  const start=Date.now()
  let up=false
  while (Date.now()-start<15000) {
    try { await fetch(`http://127.0.0.1:${port}/json/version`); up=true; break }
    catch { await new Promise(r=>setTimeout(r,200)) }
  }
  if (!up) {
    console.error('Could not start headless Chromium')
    cleanup()
    process.exit(2)
  }
}

const targets=await fetch(`http://127.0.0.1:${port}/json/list`).then(r=>r.json())
const page=targets.find(t=>t.type==='page')
ws=new WebSocket(page.webSocketDebuggerUrl)
await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject})
ws.onmessage=event=>{
  const message=JSON.parse(event.data)
  if (message.method==='Runtime.exceptionThrown') {
    exceptions.push(message.params.exceptionDetails.exception?.description||message.params.exceptionDetails.text)
  }
  if (message.method==='Log.entryAdded') {
    const entry=message.params.entry
    if (entry.source==='security' || /content security policy/i.test(entry.text)) securityLogs.push(entry.text)
  }
  if (!message.id||!pending.has(message.id)) return
  const {resolve,reject}=pending.get(message.id)
  pending.delete(message.id)
  if (message.error) reject(new Error(message.error.message))
  else resolve(message.result)
}
function send(method,params={}) {
  const id=++nextId
  ws.send(JSON.stringify({id,method,params}))
  return new Promise((resolve,reject)=>pending.set(id,{resolve,reject}))
}
async function evaluate(expression) {
  const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text)
  return result.result?.value
}
async function waitFor(expression,timeout=20000) {
  const start=Date.now()
  while (Date.now()-start<timeout) {
    if (await evaluate(expression)) return
    await new Promise(r=>setTimeout(r,250))
  }
  throw new Error('Timed out waiting for '+expression)
}
async function reload() {
  await send('Page.navigate',{url:ORIGIN+'/'})
  await waitFor('document.readyState==="complete" && document.querySelectorAll("tbody tr").length===12')
  await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
}

await send('Runtime.enable')
await send('Page.enable')
await send('Log.enable')
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false})
await send('Emulation.setEmulatedMedia',{features:[{name:'hover',value:'hover'},{name:'pointer',value:'fine'}]})
await reload()

check('build marker matches the deployment',await evaluate(`document.querySelector('#build').textContent==='Build ${EXPECTED_BUILD}'`))
const defaults=await evaluate(`(()=>{
 const zoom=getComputedStyle(document.documentElement).zoom
 return {zoom,compact:document.documentElement.classList.contains('compact-table'),
  compactQueue:document.documentElement.classList.contains('compact-queue'),
  tagsAll:document.querySelector('#tag-count input:checked').value==='0',
  rows:document.querySelectorAll('tbody tr').length,
  tagCounts:[...document.querySelectorAll('tbody tr')].map(row=>row.querySelectorAll('.tags .tag').length)}
})()`)
check('first-use defaults compact the wishlist and queue at Medium zoom',defaults.zoom==='1.35'&&defaults.compact&&defaults.compactQueue&&defaults.tagsAll,JSON.stringify(defaults))
check('demo renders 12 rows with tags throughout',defaults.rows===12&&defaults.tagCounts.every(count=>count>=1)&&defaults.tagCounts.filter(count=>count>=9).length>=8,JSON.stringify(defaults.tagCounts))
const pulse=await evaluate(`(()=>{
 const view=document.querySelector('#view')
 const style=getComputedStyle(view)
 const before={pulse:view.classList.contains('pulse'),animated:style.animationName==='view-pulse',
  ring:style.boxShadow!=='none'}
 view.click()
 const seen=localStorage.getItem('wishcrate:view-seen')==='true'&&!view.classList.contains('pulse')
 document.querySelector('#appearance').hidePopover()
 return {before,seen}
})()`)
check('view button pulses with a persistent ring until first use',pulse.before.pulse&&pulse.before.animated&&pulse.before.ring&&pulse.seen,JSON.stringify(pulse))
const geometry=await evaluate(`(()=>{
 const bar=document.querySelector('.top').offsetHeight
 const banner=document.querySelector('.banner')
 return {bar,bannerHeight:banner.offsetHeight,
  titleFont:parseFloat(getComputedStyle(banner.querySelector('h2')).fontSize),
  titleWrap:getComputedStyle(document.querySelector('.release .meta a')).textWrap}
})()`)
check('header geometry matches the slimmed design',Math.abs(geometry.bar-60)<=1,JSON.stringify(geometry))
check('compact floating banner uses the 19px title',geometry.bannerHeight===40&&Math.abs(geometry.titleFont-19)<0.1,JSON.stringify(geometry))
check('release titles balance their wraps',geometry.titleWrap==='balance')
const singleEntry=await evaluate(`(()=>{
 const list=document.querySelector('#list')
 const entries=[...list.children]
 list.replaceChildren(entries[0])
 const entry=list.children[0].getBoundingClientRect().height
 const height=list.getBoundingClientRect().height
 list.replaceChildren(...entries)
 return {slack:Math.round((height-entry)*10)/10}
})()`)
check('a single queue entry leaves no spare list space',singleEntry.slack<8,JSON.stringify(singleEntry))
const queuePersistence=await evaluate(`(async()=>{
 const before=document.querySelectorAll('#list .entry').length
 const toggle=document.querySelector('tbody [data-action=toggle]')
 toggle.click()
 await new Promise(r=>setTimeout(r,300))
 return {before,after:document.querySelectorAll('#list .entry').length}
})()`)
check('queue accepts entries from live rows',queuePersistence.after===queuePersistence.before+1,JSON.stringify(queuePersistence))
await reload()
check('queue persists across reload',await evaluate(`document.querySelectorAll('#list .entry').length===${queuePersistence.after}`))

// Load the live wishlist and check real rows as they stream in.
await evaluate(`(()=>{
 document.querySelector('#name').value='${FAN}'
 document.querySelector('form').requestSubmit()
})()`)
await waitFor(`document.querySelectorAll('tbody tr').length>100`,90000)
await evaluate(`document.querySelector('#details')?.click();true`)
await waitFor(`[...document.querySelectorAll('tbody tr')].filter(row=>row.querySelectorAll('.tags .tag').length>=2).length>=40`,300000)
const live=await evaluate(`(()=>{
 const rows=[...document.querySelectorAll('tbody tr')]
 const withTags=rows.filter(row=>row.querySelectorAll('.tags .tag').length>=2).length
 const withPrices=rows.filter(row=>/\\d|NYP/.test(row.querySelector('.price')?.textContent||'')).length
 const multiLine=[...rows.filter(row=>{
  const tags=row.querySelectorAll('.tags .tag')
  return tags.length&&new Set([...tags].map(chip=>chip.offsetTop)).size>1
 })]
 const broken=multiLine.filter(row=>row.querySelector('br.tag-break'))
 return {rows:rows.length,withTags,withPrices,multiLine:multiLine.length,broken:broken.length,
  avatar:!!document.querySelector('#avatar img')}
})()`)
check('live wishlist streams rows with tags and prices',live.rows>100&&live.withTags>=40&&live.withPrices>=40,JSON.stringify(live))
check('live rows show the fan avatar',live.avatar,JSON.stringify(live))
check('live wrapped tags balance their lines with explicit breaks',live.multiLine>0&&live.broken===live.multiLine,JSON.stringify(live))
const currencies=await evaluate(`document.querySelector('#currency').options.length`)
check('fiat currency menu is populated',currencies>20,`options ${currencies}`)

check('no browser exceptions',exceptions.length===0,exceptions[0]||'')
check('no content security policy violations',securityLogs.length===0,securityLogs[0]||'')

console.log(`${passed} passed, ${failed} failed`)
cleanup()
process.exit(failed?1:0)
