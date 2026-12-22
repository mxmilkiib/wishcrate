#!/usr/bin/env node
// Browser smoke test. Reuses or replaces the Python server as its mode
// requires, drives headless Chromium over CDP against the demo and
// simulated wishlist responses, then exits non-zero if any check fails.
// Usage: node scripts/smoke.mjs [--built]

import {execSync,spawn} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const built=process.argv.includes('--built')
const ORIGIN=built?'http://127.0.0.1:8766':'http://127.0.0.1:8765'
const CHROME=process.env.CHROMIUM_BIN||'chromium'
const port=20000+Math.floor(Math.random()*20000)
const profile=mkdtempSync(join(tmpdir(),'wishcrate-smoke-'))
let server,browser,ws,nextId=0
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
  if (server) server.kill('SIGKILL')
  try { rmSync(profile,{recursive:true,force:true}) } catch {}
}
process.on('SIGINT',()=>{cleanup();process.exit(2)})
process.on('uncaughtExceptionMonitor',cleanup)

async function probe() {
  try { return (await fetch(ORIGIN,{signal:AbortSignal.timeout(2000)})).ok }
  catch { return false }
}
// Find port occupants by socket lookup rather than pgrep: a process that
// listens on the test port can never be the invoking shell, so there is no
// self-match. Only ever kill processes whose cmdline is server.py.
const serverPort=new URL(ORIGIN).port
function listenerPids() {
  try {
    const out=execSync(`ss -tlnpH 'sport = :${serverPort}'`,{encoding:'utf8',stdio:['ignore','pipe','ignore']})
    return [...out.matchAll(/pid=(\d+)/g)].map(match=>Number(match[1]))
  } catch { return [] }
}
function isPythonServer(pid) {
  try { return readFileSync(`/proc/${pid}/cmdline`,'utf8').includes('server.py') }
  catch { return false }
}
async function freePort() {
  const victims=listenerPids().filter(isPythonServer)
  if (!victims.length) return
  for (const pid of victims) { try { process.kill(pid,'SIGKILL') } catch {} }
  const start=Date.now()
  while (Date.now()-start<3000 && listenerPids().length) await new Promise(r=>setTimeout(r,100))
}
// The dev server reads public/ from disk per request, so reuse is always
// fresh. The built server registers its hashed asset paths at startup, so a
// reused one 404s the new assets after a rebuild; always replace it. A port
// that answers nothing gets the same treatment, since the server may be hung.
const reusable=!built && await probe()
if (!reusable) {
  await freePort()
  server=spawn('python3',built?['server.py','--built']:['server.py'],{cwd:new URL('..',import.meta.url).pathname,stdio:'ignore'})
  const start=Date.now()
  while (Date.now()-start<10000) {
    if (await probe()) break
    await new Promise(r=>setTimeout(r,200))
  }
  if (!await probe()) {
    console.error('Could not start server.py at '+ORIGIN)
    cleanup()
    process.exit(2)
  }
}

// The browser's own stderr is the only evidence when it cannot start at
// all, and CI runners can be slow enough that a cold start outlives a
// short probe - keep the output and give the start thirty seconds.
browser=spawn(CHROME,[
  '--headless=new','--no-first-run','--disable-session-crashed-bubble',
  '--hide-crash-restore-bubble','--disable-gpu',
  '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,'about:blank'
],{stdio:['ignore','ignore','pipe']})
let browserErr=''
browser.stderr.on('data',chunk=>{ browserErr=(browserErr+chunk).slice(-4000) })
{
  const start=Date.now()
  let up=false
  while (Date.now()-start<30000) {
    try { await fetch(`http://127.0.0.1:${port}/json/version`); up=true; break }
    catch { await new Promise(r=>setTimeout(r,200)) }
  }
  if (!up) {
    console.error('Could not start headless Chromium')
    if (browserErr.trim()) console.error('browser stderr:',browserErr.trim().slice(-1500))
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
async function waitFor(expression,timeout=15000) {
  const start=Date.now()
  while (Date.now()-start<timeout) {
    if (await evaluate(expression)) return
    await new Promise(r=>setTimeout(r,150))
  }
  let state=''
  try {
    state=JSON.stringify(await evaluate(`(()=>({ready:document.readyState,dialog:!!document.querySelector('#restore')?.open,
     rows:document.querySelectorAll('tbody tr').length,currency:document.querySelector('#currency')?.value,
     err:document.querySelector('#restore-error')?.textContent||'',url:location.href,
     hist:JSON.stringify(history.state),
     pops:(window.__popSpy||[]).join(' '),
     notice:document.querySelector('#notice')?.textContent||'',
     trace:(window.__restoreTrace||[]).join(' ')}))()`))
  } catch (e) { state='probe failed: '+e.message }
  // Page exceptions are captured node-side, not in the page, so append them
  // here rather than in the probe - a crashing load is otherwise invisible.
  const thrown=exceptions.length?' exceptions: '+exceptions.join(' | ').slice(0,500):''
  throw new Error('Timed out waiting for '+expression+' state '+state+thrown)
}
async function emulate(width,height=850) {
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<701})
  await send('Emulation.setEmulatedMedia',{features:[{name:'hover',value:'hover'},{name:'pointer',value:'fine'}]})
  await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
}
async function press(key,code) {
  for (const type of ['keyDown','keyUp']) {
    const text=key==='Enter'&&type==='keyDown'?'\r':''
    await send('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:code,text})
  }
}
async function reload() {
  await send('Page.navigate',{url:ORIGIN+'/'})
  await waitFor('document.readyState==="complete" && document.querySelectorAll("tbody tr").length===12')
  await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
}
async function setAppearance(appearance) {
  await evaluate(`localStorage.setItem('wishcrate:appearance',${JSON.stringify(JSON.stringify({uiSize:1,...appearance}))});true`)
  await reload()
}

await send('Runtime.enable')
await send('Page.enable')
await send('Log.enable')
// Keep regression checks independent of live artwork, embeds and exchange rates.
await send('Network.enable')
await send('Network.setBlockedURLs',{urls:['https://*']})
await emulate(1440)
await reload()
check('help exposes a build or local-development marker',await evaluate(`/^(Local development|Build [0-9a-f]{10})$/.test(document.querySelector('#build').textContent)`))
check('help build line reports local publication state',await evaluate(`/^(Local development|Build [0-9a-f]{10}) - not published$/.test(document.querySelector('.build-meta').textContent.replace(/\\s+/g,' '))`))
check('publication age handles fresh and elapsed builds',await evaluate(`publicationAge(999)==='just now' && publicationAge(120e3)==='2 minutes ago'`))
check('view menu groups appearance, wishlist, buy next and plan options in order',await evaluate(`(()=>{
 const expected=['theme','dark','ui-size','tight','compact-table','hover-actions','hide','tag-count','nowrap','wide','price-first','convert','queue-position','compact-queue','backups','reset-view']
 const menu=document.querySelector('#appearance')
 const actual=[...menu.children].map(element=>element.id||(element.classList.contains('switch')&&element.querySelector('input')?.id)||element.classList[0]).filter(Boolean)
 const headings=[...menu.querySelectorAll(':scope>strong,.backups>strong')].map(element=>element.textContent)
 return expected.join('|')===actual.join('|')&&headings.join('|')==='Appearance|Wishlist|Buy next|Plan backups'
})()`))
const resetStyle=await evaluate(`(()=>{
 const style=getComputedStyle(document.querySelector('#reset-view'))
 return {display:style.display,justifyContent:style.justifyContent,borderTopWidth:style.borderTopWidth,
  borderTopStyle:style.borderTopStyle,paddingTop:style.paddingTop}
})()`)
check('reset link is right aligned below a divider',resetStyle.display==='flex'&&['flex-end','flow-end'].includes(resetStyle.justifyContent)&&
 parseFloat(resetStyle.borderTopWidth)>0&&resetStyle.borderTopStyle==='solid'&&resetStyle.paddingTop==='16px',JSON.stringify(resetStyle))
const viewPulse=await evaluate(`(()=>{
 const view=document.querySelector('#view'),menu=document.querySelector('#appearance')
 const before={pulse:view.classList.contains('pulse'),animated:getComputedStyle(view).animationName!=='none'}
 view.click()
 const open=menu.matches(':popover-open')
 const after={pulse:view.classList.contains('pulse'),seen:localStorage.getItem('wishcrate:view-seen')==='true'}
 if (open) menu.hidePopover()
 return {before,open,after}
})()`)
check('view button pulses until first use',viewPulse.before.pulse&&viewPulse.before.animated&&viewPulse.open&&
 !viewPulse.after.pulse&&viewPulse.after.seen,JSON.stringify(viewPulse))
if (built) {
  check('deployed asset names match their contents',await evaluate(`(async()=>{
    const assets=[...document.querySelectorAll('script[src],link[rel=stylesheet],.crate use')]
    for (const asset of assets) {
      const path=asset.getAttribute('src')||asset.getAttribute('href')
      const response=await fetch(path)
      const hash=await crypto.subtle.digest('SHA-256',await response.arrayBuffer())
      const digest=Array.from(new Uint8Array(hash).slice(0,8),b=>b.toString(16).padStart(2,'0')).join('')
      if (!response.ok || !path.startsWith('/assets/') || !path.includes('.'+digest+'.')) return false
    }
    return document.querySelector('#build').textContent.startsWith('Build ') && assets.length===4
  })()`))
}
await press('Tab',9)
check('keyboard navigation starts with a visible shortcut',await evaluate(`document.activeElement.matches('.shortcut') && document.activeElement.offsetWidth>1`))
await press('Enter',13)
check('search shortcut moves focus into the wishlist',await evaluate(`document.activeElement.id==='search'`))
await evaluate(`document.querySelector('[data-focus="#fold"]').focus()`)
await press('Enter',13)
const foldFocused=await evaluate(`document.activeElement.id==='fold'`)
await evaluate(`document.querySelector('[data-focus="#player iframe"]').focus()`)
await press('Enter',13)
check('shortcut buttons reach Buy next and the player',foldFocused&&await evaluate(`document.activeElement.matches('#player iframe')`))
await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
check('reduced motion suppresses both pulse animations',await evaluate(`['#help','#view','.now-playing .preview svg'].every(selector=>getComputedStyle(document.querySelector(selector)).animationName==='none')`))
await emulate(1440)
// Check the actual defaults before calibrating the pixel measurements.
const initial=await evaluate(`(()=>{
 const q=document.querySelector('#queue')
 document.querySelector('#queue-move').dispatchEvent(new KeyboardEvent('keydown',{key:'End'}))
 const nav=document.querySelector('#scroll-controls').getBoundingClientRect()
 const player=document.querySelector('#player').getBoundingClientRect()
 const anchors=[...document.querySelectorAll('.release .meta a')]
 const measure=a=>{
  const range=document.createRange()
  range.selectNodeContents(a)
  return [...range.getClientRects()].map(rect=>rect.width)
 }
 const title=anchors.find(a=>measure(a).length===2)||anchors[0]
 const lines=measure(title)
 return {top:q.getBoundingClientRect().top,compact:document.querySelector('#compact-table').checked,
  compactQueue:document.querySelector('#compact-queue').checked&&document.documentElement.classList.contains('compact-queue'),
  tagsAll:document.querySelector('#tag-count input:checked').value==='0',
  zoom:getComputedStyle(document.documentElement).zoom,gap:nav.left-player.right,
  titleWrap:getComputedStyle(title).textWrap,titleLines:lines.length,
  titleRatio:lines.length===2?Math.min(...lines)/Math.max(...lines):1,
  delta:Math.abs(nav.top+nav.height/2-player.top-player.height/2)}
})()`)
check('Medium compact layout keeps the queue on screen',initial.zoom==='1.35'&&initial.compact&&initial.top>=12,JSON.stringify(initial))
check('first-use defaults compact Buy next and show all tags',initial.compactQueue&&initial.tagsAll,JSON.stringify(initial))
check('wrapped release titles balance their lines',initial.titleWrap==='balance'&&initial.titleLines===2&&initial.titleRatio>0.55,JSON.stringify(initial))
check('scroll controls align beside the player',initial.gap>0&&initial.delta<2,JSON.stringify(initial))
await emulate(1024)
check('username field remains usable at Medium',await evaluate(`document.querySelector('#name').offsetWidth>100`))
await emulate(390)
await setAppearance({uiSize:1.9,'compact-table':false})
check('XL phone layout keeps queue entries reachable',await evaluate(`document.querySelector('#list').clientHeight>0`))
check('XL phone layout keeps backup controls reachable',await evaluate(`(()=>{
 const pop=document.querySelector('#appearance')
 pop.showPopover()
 pop.scrollTop=pop.scrollHeight
 const rect=document.querySelector('.backup-actions').getBoundingClientRect()
 pop.hidePopover()
 return rect.left>=0 && rect.right<=innerWidth && rect.top>0 && rect.bottom<=innerHeight
})()`))
check('explicit compact opt-out persists',await evaluate(`!document.documentElement.classList.contains('compact-table')`))
await emulate(1440)
// Pin the interface size to zoom 1 so scaling does not distort measurements
await setAppearance({})

// Demo baseline
const base=await evaluate(`(()=>{
 const q=document.querySelector('#queue')
 return {
  rows:document.querySelectorAll('tbody tr').length,
  placement:document.documentElement.dataset.placement,
  queuePosition:getComputedStyle(q).position,
  handleVisible:getComputedStyle(document.querySelector('#queue-move')).display!=='none',
  bottom:parseFloat(getComputedStyle(q).bottom),
  retryHidden:document.querySelector('#retry-failed').hidden,
  detailsHidden:document.querySelector('#details').hidden,
  lightDeep:getComputedStyle(document.documentElement).getPropertyValue('--accent-deep').trim(),
  playerPadding:getComputedStyle(document.querySelector('#player')).paddingTop
 }})()`)
check('demo renders 12 rows',base.rows===12,`got ${base.rows}`)
check('default placement is floating with fixed queue',base.placement==='floating'&&base.queuePosition==='fixed',JSON.stringify(base))
check('floating move handle visible',base.handleVisible)
check('queue starts 64px from bottom',base.bottom===64,`got ${base.bottom}`)
check('retry button hidden without failures',base.retryHidden)
check('details button hidden when nothing missing',base.detailsHidden)
check('light theme uses a deep accent',base.lightDeep==='#bf3f0f',base.lightDeep)
check('player uses 4px vertical padding',base.playerPadding==='4px',base.playerPadding)
const emptyFloating=await evaluate(`(()=>{
 const list=document.querySelector('#list')
 const entries=[...list.children]
 list.replaceChildren()
 const height=document.querySelector('#queue').offsetHeight
 const drop=document.querySelector('.drop').offsetHeight
 list.replaceChildren(...entries)
 return {height,drop}
})()`)
check('empty floating queue uses a shorter drop target',emptyFloating.drop===80&&emptyFloating.height<250,JSON.stringify(emptyFloating))
const singleEntry=await evaluate(`(()=>{
 const list=document.querySelector('#list')
 const entries=[...list.children]
 list.replaceChildren(entries[0])
 const entry=list.children[0].getBoundingClientRect().height
 const height=list.getBoundingClientRect().height
 list.replaceChildren(...entries)
 return {entry:Math.round(entry*10)/10,list:Math.round(height*10)/10,slack:Math.round((height-entry)*10)/10}
})()`)
check('a single queue entry leaves no spare list space',singleEntry.slack<8,JSON.stringify(singleEntry))
const floatingBanner=await evaluate(`(async()=>{
 const input=document.querySelector('#compact-queue'),banner=document.querySelector('.banner')
 const measure=()=>({height:banner.offsetHeight,paragraph:getComputedStyle(banner.querySelector('p')).display,
  titleFont:parseFloat(getComputedStyle(banner.querySelector('h2')).fontSize)})
 const compact=measure()
 input.click()
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 const full=measure()
 input.click()
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 return {compact,full,restored:input.checked}
})()`)
check('compact floating Buy next shortens its header',floatingBanner.compact.height===40&&floatingBanner.compact.paragraph==='none'&&
 Math.abs(floatingBanner.compact.titleFont-19)<0.1&&floatingBanner.full.height>floatingBanner.compact.height+30&&
 floatingBanner.full.paragraph==='block'&&floatingBanner.full.titleFont>floatingBanner.compact.titleFont+5&&floatingBanner.restored,JSON.stringify(floatingBanner))
const crateClearance=await evaluate(`(()=>{
 const crate=document.querySelector('.crate').getBoundingClientRect(),move=document.querySelector('#queue-move').getBoundingClientRect()
 return {crateRight:Math.round(crate.right),moveLeft:Math.round(move.left),gap:Math.round((move.left-crate.right)*10)/10,moveVisible:move.width>0}
})()`)
check('floating crate art clears the repositioning handle',crateClearance.moveVisible&&crateClearance.gap>=0,JSON.stringify(crateClearance))
const compactEdges=await evaluate(`(async()=>{
 const input=document.querySelector('#compact-queue'),totals=document.querySelector('.totals'),banner=document.querySelector('.banner')
 const measure=()=>({bannerPadding:parseFloat(getComputedStyle(banner).paddingTop),totalsPadding:parseFloat(getComputedStyle(totals).paddingTop),
  totalsHeight:totals.offsetHeight,strongFont:parseFloat(getComputedStyle(totals.querySelector('strong')).fontSize)})
 const compact=measure()
 input.click()
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 const full=measure()
 input.click()
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 return {compact,full,restored:input.checked}
})()`)
check('compact Buy next tightens its top and bottom inner edges',Math.abs(compactEdges.compact.bannerPadding-5)<0.1&&Math.abs(compactEdges.compact.totalsPadding-6)<0.1&&
 Math.abs(compactEdges.compact.strongFont-17)<0.1&&compactEdges.compact.totalsHeight<compactEdges.full.totalsHeight-10&&
 compactEdges.full.totalsPadding>compactEdges.compact.totalsPadding+8&&compactEdges.restored,JSON.stringify(compactEdges))
const purchaseActions=await evaluate(`(()=>{
 const source=items[0]
 const state=item=>{
  const row=syncRow(item),buy=row.querySelector('.buy')
  return {link:buy?.tagName==='A',small:!!row.querySelector('small'),
   unavailable:buy?.classList.contains('unavailable'),text:buy?.textContent||'',title:buy?.title||''}
 }
 return {
  unavailable:state({...source,buy:false,tags:[],price:null,currency:'USD'}),
  free:state({...source,buy:false,tags:[],price:0,currency:'EUR'}),
  unknown:state({...source,buy:false,tags:undefined,price:undefined,currency:undefined})
 }
})()`)
check('purchase actions stay links as availability becomes known',Object.values(purchaseActions).every(action=>action.link&&!action.small)&&
 purchaseActions.unavailable.unavailable&&purchaseActions.unavailable.title.includes('unavailable')&&
 !purchaseActions.free.unavailable&&purchaseActions.free.text==='€'&&
 !purchaseActions.unknown.unavailable&&purchaseActions.unknown.text==='¤',JSON.stringify(purchaseActions))

// Reset returns every View menu control and queue presentation preference to
// its markup default without erasing queued or skipped releases.
await setAppearance({uiSize:1.9,theme:'ocean',dark:true,tight:true,convert:false,'compact-table':false,tagsShown:2,
 nowrap:true,wide:true,'hover-actions':true,placement:'side','compact-queue':false,folded:true,floatBottom:200})
const reset=await evaluate(`(async()=>{
 document.querySelector('#hide').click()
 document.querySelector('#appearance').showPopover()
 document.querySelector('#reset-view').click()
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 const appearance=JSON.parse(localStorage.getItem('wishcrate:appearance')||'{}')
 const plan=JSON.parse(localStorage.getItem('wishcrate:plan')||'{}')
 const q=document.querySelector('#queue')
 return {keys:Object.keys(appearance).length,hash:location.hash,
  zoom:getComputedStyle(document.documentElement).getPropertyValue('--ui-size').trim(),
  theme:document.documentElement.dataset.theme,dark:document.documentElement.classList.contains('dark'),
  convert:document.querySelector('#convert').checked,compactTable:document.documentElement.classList.contains('compact-table'),
  tagsAll:document.querySelector('#tag-count input[value="0"]').checked,
  widthOptions:!document.querySelector('#nowrap').checked&&!document.querySelector('#wide').checked&&!document.querySelector('#hover-actions').checked,
  hide:document.querySelector('#hide').checked,placement:document.documentElement.dataset.placement,
  compactQueue:document.documentElement.classList.contains('compact-queue'),folded:document.documentElement.classList.contains('folded'),
  queuePosition:getComputedStyle(q).position,bottom:parseFloat(getComputedStyle(q).bottom),
  rows:document.querySelectorAll('tbody tr').length,queued:queue.length,skipped:skipped.size,storedSkipped:plan.skipped?.length}
})()`)
check('reset link restores default view state without erasing plan',reset.keys===0&&reset.hash===''&&reset.zoom==='1.35'&&
 reset.theme===''&&!reset.dark&&reset.convert&&reset.compactTable&&reset.tagsAll&&reset.widthOptions&&!reset.hide&&
 reset.placement==='floating'&&reset.compactQueue&&!reset.folded&&reset.queuePosition==='fixed'&&reset.bottom===64&&
 reset.rows===12&&reset.queued===4&&reset.skipped===2&&reset.storedSkipped===2,JSON.stringify(reset))
await setAppearance({})

// Keyboard movement and persistence, measured with the player closed so the
// viewport edge is the only clamp
const keys=await evaluate(`(()=>{
 document.querySelector('#player-close').click()
 const handle=document.querySelector('#queue-move'),q=document.querySelector('#queue')
 const press=(key,shift=false)=>handle.dispatchEvent(new KeyboardEvent('keydown',{key,shiftKey:shift,bubbles:true,cancelable:true}))
 const before=parseFloat(getComputedStyle(q).bottom)
 press('ArrowUp')
 const up=parseFloat(getComputedStyle(q).bottom)
 press('End')
 const end=parseFloat(getComputedStyle(q).bottom)
 press('Home')
 const home=parseFloat(getComputedStyle(q).bottom)
 const stored=JSON.parse(localStorage.getItem('wishcrate:appearance')).floatBottom
 return {before,up,end,home,stored}
})()`)
check('ArrowUp raises queue by 24px',keys.up-keys.before===24,JSON.stringify(keys))
check('End and Home clamp inside viewport',keys.end>keys.up&&keys.home===12,JSON.stringify(keys))
check('keyboard position persists to storage',keys.stored===12,`stored ${keys.stored}`)

// Reserve the bottom row for the player and navigation.
const clamped=await evaluate(`(()=>{
 document.querySelector('tbody tr button[data-action="preview"]')?.click()
 const handle=document.querySelector('#queue-move'),q=document.querySelector('#queue')
 handle.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true,cancelable:true}))
 const bottom=parseFloat(getComputedStyle(q).bottom)
 const player=document.querySelector('#player').getBoundingClientRect()
 const qr=q.getBoundingClientRect()
 const overlapY=Math.max(0,Math.min(qr.bottom,player.bottom)-Math.max(qr.top,player.top))
 document.querySelector('#player-close').click()
 return {bottom,overlapY,playerHeight:player.height}
})()`)
check('player overlap lifts the queue clamp',clamped.overlapY===0&&clamped.bottom>=clamped.playerHeight,JSON.stringify(clamped))

// Pointer dragging
await setAppearance({placement:'floating',folded:false,floatBottom:64})
const dragRect=await evaluate(`(()=>{const r=document.querySelector('#queue-move').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
await send('Input.dispatchMouseEvent',{type:'mousePressed',x:dragRect.x,y:dragRect.y,button:'left',clickCount:1})
await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:dragRect.x,y:dragRect.y-120,button:'left',buttons:1})
await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:dragRect.x,y:dragRect.y-120,button:'left',buttons:0})
await new Promise(r=>setTimeout(r,200))
const drag=await evaluate(`(()=>{
 const q=document.querySelector('#queue')
 return {bottom:parseFloat(getComputedStyle(q).bottom),stored:JSON.parse(localStorage.getItem('wishcrate:appearance')).floatBottom}
})()`)
check('dragging raises queue by drag distance',Math.abs(drag.bottom-184)<2,JSON.stringify(drag))
check('dragged position persists to storage',Math.abs((drag.stored||0)-drag.bottom)<1,JSON.stringify(drag))

// Scroll controls stay clear of the floating queue
const collision=await evaluate(`(()=>{
 const rr=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom}}
 const overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y))
 return overlap(rr(document.querySelector('#queue')),rr(document.querySelector('#scroll-controls')))
})()`)
check('scroll controls do not overlap floating queue',collision===0,`overlap ${collision}px²`)

// Release-name preference changes width in floating placement
const widths=await evaluate(`(()=>{
 const main=document.querySelector('main.wrap')
 document.documentElement.classList.add('wide')
 const wide=main.offsetWidth
 document.documentElement.classList.remove('wide')
 const narrow=main.offsetWidth
 return {wide,narrow}
})()`)
check('release-name preference changes width while floating',widths.wide>widths.narrow,JSON.stringify(widths))

// Neutralise every row so width preferences can only expand for controlled content.
await evaluate(`(()=>{
 for (const sample of samples) {
  sample.tags=['electronic','ambient']
  if (samples.indexOf(sample)>2) {
   sample.title='EP'
   sample.artist='A'
  }
 }
 return load('')
})()`)

// Tags that already fit must not widen the layout at all.
const fitting=await evaluate(`(async()=>{
 const width=()=>document.querySelector('main.wrap').offsetWidth
 const settle=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 const before=width()
 document.querySelector('#nowrap').click()
 await settle()
 const on=width()
 document.querySelector('#nowrap').click()
 await settle()
 return {before,on,off:width()}
})()`)
check('fitting tags do not widen the layout',Math.abs(fitting.on-fitting.before)<3&&fitting.off===fitting.before,JSON.stringify(fitting))

// Placements
await setAppearance({placement:'side',folded:false})
const side=await evaluate(`(()=>{
 const q=document.querySelector('#queue'),section=document.querySelector('section')
 return {position:getComputedStyle(q).position,columns:getComputedStyle(document.querySelector('.layout')).gridTemplateColumns.split(' ').length,
  beside:q.getBoundingClientRect().x>section.getBoundingClientRect().x+200,
  handleHidden:getComputedStyle(document.querySelector('#queue-move')).display==='none',
  inlineCleared:document.querySelector('#queue').style.bottom===''}
})()`)
check('side placement keeps sticky sidebar',side.position==='sticky'&&side.columns===2&&side.beside,JSON.stringify(side))
check('move handle hidden and inline bottom cleared outside floating',side.handleHidden&&side.inlineCleared,JSON.stringify(side))

// Measure actual column changes, not just the width of the outer wrapper.
await emulate(1920,900)
await setAppearance({placement:'side',folded:false,uiSize:1.35})
// Craft the width-test inputs relative to the measured layout rather than
// hard-coding tag lists: the windows move with demo content, zoom and fonts.
// The crafted row lands midway between the default width and the expansion
// cap, so it wraps at default, fits expanded and expands only partway.
await evaluate(`(async()=>{
 const settle=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 const zoom=parseFloat(getComputedStyle(document.documentElement).zoom)||1
 for (const sample of samples) {
  sample.tags=['electronic','ambient']
  if (samples.indexOf(sample)>1) {
   sample.title='EP'
   sample.artist='A'
  }
 }
 samples[2].title='A longer title that can use the extra space in the Release column'
 samples[0].tags=['experimental','ambient','avant','new age','synth','electronic']
 load('')
 await settle()
 const table=()=>document.querySelector('table')
 const row0=()=>document.querySelectorAll('tbody tr')[0]
 const row2=()=>document.querySelectorAll('tbody tr')[2]
 const chips=()=>[...row0().querySelectorAll('.tag')]
 const margin=parseFloat(getComputedStyle(chips()[0]).marginRight)||0
 const natural=()=>chips().reduce((w,c)=>w+c.offsetWidth+margin,-margin)
 const box=()=>row0().querySelector('.tags')
 const padding=parseFloat(getComputedStyle(box()).paddingRight)||0
 const available=box().clientWidth-padding-2
 const defaultRelease=table().tHead.rows[0].cells[0].offsetWidth
 const overhead=row2().querySelector('.release').offsetWidth-row2().querySelector('.meta a').offsetWidth
 const titleLink=row2().querySelector('.meta a')
 const titleWidth=text=>{
  const clone=titleLink.cloneNode(true)
  clone.style.cssText='white-space:nowrap;position:absolute;visibility:hidden'
  clone.textContent=text
  document.body.appendChild(clone)
  const width=clone.offsetWidth
  clone.remove()
  return width
 }
 // Measure the flexible budget at the expansion cap with maximal content.
 samples[0].tags=Array(12).fill('experimental electronic')
 load('')
 await settle()
 document.querySelector('#nowrap').click()
 document.querySelector('#wide').click()
 await settle()
 const flexible=table().offsetWidth-table().tHead.querySelector('th.price').offsetWidth-table().tHead.rows[0].cells[3].offsetWidth
 document.querySelector('#nowrap').click()
 document.querySelector('#wide').click()
 await settle()
 // Share the budget: enough release width to unwrap the crafted title, the
 // rest for tags, with both demands exceeding what the default layout offers.
 const releaseTarget=Math.round(flexible*0.52)
 const target=Math.round(flexible*0.44)
 const titleTarget=releaseTarget-overhead-25
 // A permanently demanding title: far wider than any achievable release
 // column, so every extra pixel of width reduces its wrapping and the width
 // preferences always find release value to weigh against the tags.
 const baseTitle='A longer title that needs space'
 samples[2].title=baseTitle+' extra'.repeat(30)
 const base=['experimental','electronic']
 samples[0].tags=[...base,'x'.repeat(20)]
 load('')
 await settle()
 const w20=chips().at(-1).offsetWidth
 samples[0].tags=[...base,'x']
 load('')
 await settle()
 const w1=chips().at(-1).offsetWidth
 const perChar=(w20-w1)/19,chipOverhead=w1-perChar
 samples[1].tags=['jazz','ambient']
 let fillerLength=20
 for (let attempt=0;attempt<3;attempt++) {
  samples[0].tags=[...base,'x'.repeat(fillerLength)]
  load('')
  await settle()
  const error=target-natural()
  if (Math.abs(error)<8) break
  fillerLength=Math.max(2,fillerLength+Math.round(error/perChar))
 }
 samples[0].tags=[...base,'x'.repeat(fillerLength)]
 load('')
 await settle()
 window.__widthCraft={available:Math.round(available),flexible,defaultRelease,overhead,releaseTarget,titleTarget,
  titleAchieved:titleWidth(samples[2].title),tagsTarget:target,tagsAchieved:Math.round(natural())}
})()`)
async function tableLayout(toggle) {
 if(toggle) await evaluate(`document.querySelector('#${toggle}').click()`)
 await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
 return evaluate(`(()=>{
  const table=document.querySelector('table')
  const chips=table.tBodies[0].rows[0].querySelectorAll('.tag')
  const title=table.tBodies[0].rows[2].querySelector('.meta a')
  const range=document.createRange()
  range.selectNodeContents(title)
  return {width:table.offsetWidth,release:table.tHead.rows[0].cells[0].offsetWidth,
   lines:new Set([...chips].map(chip=>chip.offsetTop)).size,titleLines:range.getClientRects().length}
 })()`)
}
const normalLayout=await tableLayout()
const tagsLayout=await tableLayout('nowrap')
const bothLayout=await tableLayout('wide')
const layouts=JSON.stringify({normalLayout,tagsLayout,bothLayout})
check('tag preference uses spare screen width to reduce wrapping',
 tagsLayout.width>normalLayout.width&&normalLayout.lines>1&&tagsLayout.lines===1&&tagsLayout.release<=normalLayout.release+1,layouts)
check('balanced width preferences expand Release and reduce title wrapping',
 bothLayout.release>tagsLayout.release&&bothLayout.titleLines<normalLayout.titleLines,layouts)
const nowrapLayout=await evaluate(`(()=>{
 const zoom=parseFloat(getComputedStyle(document.documentElement).zoom)||1
 const panel=document.querySelector('section>.panel')
 const gaps=[...document.querySelectorAll('tbody tr')].flatMap(row=>{
  const price=row.cells[2].getBoundingClientRect()
  return [...row.querySelectorAll('.tag,.more')].map(chip=>(price.left-chip.getBoundingClientRect().right)/zoom)
 })
 return {overflow:panel.scrollWidth-panel.clientWidth,minGap:Math.min(...gaps),
  active:getComputedStyle(document.querySelector('.tag')).whiteSpace==='nowrap'}
})()`)
check('tag-preference rows stay inside the wishlist panel',nowrapLayout.active&&nowrapLayout.overflow<=1,JSON.stringify(nowrapLayout))
check('tag-preference rows keep clear of prices',nowrapLayout.minGap>=7,JSON.stringify(nowrapLayout))
const wideLayout=await tableLayout('nowrap')
check('release preference expands further than balanced mode',wideLayout.release>bothLayout.release,JSON.stringify({wideLayout,bothLayout}))

// The crafted row sits midway in the expansion window, so the layout must
// widen only partway rather than to the cap.
const proportion=await evaluate(`(async()=>{
 const settle=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 for (const id of ['nowrap','wide']) if (document.querySelector('#'+id).checked) document.querySelector('#'+id).click()
 await settle()
 const zoom=parseFloat(getComputedStyle(document.documentElement).zoom)||1
 const tableWidth=()=>document.querySelector('table').getBoundingClientRect().width/zoom
 const before=tableWidth()
 document.querySelector('#nowrap').click()
 await settle()
 const on=tableWidth()
 const wraps=[...document.querySelectorAll('.wrap')]
 const saved=wraps.map(w=>w.style.width)
 wraps.forEach(w=>w.style.width='')
 const ceiling=tableWidth()
 wraps.forEach((w,i)=>w.style.width=saved[i])
 const lines=new Set([...document.querySelectorAll('tbody tr')[0].querySelectorAll('.tag')].map(c=>c.getBoundingClientRect().top)).size
 document.querySelector('#nowrap').click()
 return {before:Math.round(before),on:Math.round(on),ceiling:Math.round(ceiling),lines,craft:window.__widthCraft}
})()`)
check('moderate tag lengths expand only as much as needed',proportion.on>proportion.before+20&&proportion.on<proportion.ceiling-20&&proportion.lines===1,JSON.stringify(proportion))

await setAppearance({placement:'end',folded:false})
const end=await evaluate(`(()=>{
 const q=document.querySelector('#queue'),section=document.querySelector('section')
 return {afterSection:q.getBoundingClientRect().top>=section.getBoundingClientRect().bottom-1}
})()`)
check('end placement follows the wishlist',end.afterSection,JSON.stringify(end))

await setAppearance({placement:'top',folded:false})
const top=await evaluate(`(()=>{
 const q=document.querySelector('#queue'),section=document.querySelector('section')
 return {beforeSection:q.getBoundingClientRect().bottom<=section.getBoundingClientRect().top+1,
  position:getComputedStyle(q).position}
})()`)
check('top placement precedes the wishlist',top.beforeSection&&top.position==='static',JSON.stringify(top))

// Folding
await setAppearance({placement:'floating',folded:false,floatBottom:64,'compact-table':false})
const foldWidths=await evaluate(`(async()=>{
 const measure=()=>({main:document.querySelector('main.wrap').offsetWidth,
  table:document.querySelector('table').offsetWidth,
  release:document.querySelector('thead th').offsetWidth})
 const before=measure()
 document.querySelector('#fold').click()
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 return {before,after:measure()}
})()`)
check('folding keeps floating wishlist width and columns stable',await evaluate(`document.documentElement.classList.contains('folded')`)&&
 foldWidths.before.main===foldWidths.after.main&&foldWidths.before.table===foldWidths.after.table&&
 foldWidths.before.release===foldWidths.after.release,JSON.stringify(foldWidths))
const folded=await evaluate(`(()=>{
 const q=document.querySelector('#queue')
 return {handleHidden:getComputedStyle(document.querySelector('#queue-move')).display==='none',
  position:getComputedStyle(q).position,row:getComputedStyle(q).gridRowStart,
  inlineCleared:q.style.bottom===''}
})()`)
check('folded strip hides handle and clears floating position',folded.handleHidden&&folded.inlineCleared,JSON.stringify(folded))
const pinned=await evaluate(`(async()=>{
 scrollTo(0,500)
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 const q=document.querySelector('#queue')
 const measure=()=>{
  updateScrollControls()
  const zoom=parseFloat(getComputedStyle(document.documentElement).zoom)||1
  return {pinned:q.classList.contains('pinned'),edgeGap:document.documentElement.clientWidth-q.getBoundingClientRect().right,
   expectedGap:12*zoom,margin:q.style.marginRight,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth)}
 }
 const normal=measure()
 document.querySelector('input[name=uiSize][value="1.9"]').click()
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 const zoomed=measure()
 document.querySelector('input[name=uiSize][value="1"]').click()
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 scrollTo(0,0)
 return {normal,zoomed}
})()`)
check('pinned folded strip matches expanded edge spacing',Object.values(pinned).every(state=>
 state.pinned&&Math.abs(state.edgeGap-state.expectedGap)<1.5&&state.overflow===0),JSON.stringify(pinned))
const pinnedWidths=[]
for (const width of [390,1024,1920]) {
 await emulate(width)
 pinnedWidths.push(await evaluate(`(async()=>{
  scrollTo(0,500)
  updateScrollControls()
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  const q=document.querySelector('#queue')
  const zoom=parseFloat(getComputedStyle(document.documentElement).zoom)||1
  const result={width:innerWidth,pinned:q.classList.contains('pinned'),edgeGap:document.documentElement.clientWidth-q.getBoundingClientRect().right,
   expectedGap:12*zoom,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth)}
  scrollTo(0,0)
  return result
 })()`))
}
await emulate(1440)
check('pinned folded edge spacing adapts across viewport widths',pinnedWidths.every(state=>
 state.pinned&&Math.abs(state.edgeGap-state.expectedGap)<1.5&&state.overflow===0),JSON.stringify(pinnedWidths))

// Responsive behaviour
await setAppearance({placement:'floating',folded:false,floatBottom:64})
await emulate(650)
const mobile=await evaluate(`(()=>{
 return {rows:getComputedStyle(document.querySelector('tbody tr')).display,
  queueFixed:getComputedStyle(document.querySelector('#queue')).position==='fixed',
  controls:getComputedStyle(document.querySelector('#scroll-controls')).display,
  iframeWidth:document.querySelector('#player iframe').offsetWidth,
  titleHidden:getComputedStyle(document.querySelector('#player-title')).display==='none',
  overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth)}
})()`)
check('mobile rows use grid layout at 650px',mobile.rows==='grid',mobile.rows)
check('floating queue falls back to in-flow layout on mobile',!mobile.queueFixed)
check('scroll controls available at 650px',mobile.controls==='flex',mobile.controls)
check('player title hidden and iframe usable on mobile',mobile.titleHidden&&mobile.iframeWidth>400,JSON.stringify(mobile))
check('no horizontal overflow at 650px',mobile.overflow===0,`overflow ${mobile.overflow}`)

// Width breakpoints use the space left after interface zoom. Hover-only
// actions use the same container breakpoint rather than the physical viewport.
await emulate(1440)
await evaluate(`document.querySelector('#hover-actions').click()`)
// The opacity fade runs 120ms; give it ample room before measuring the resting state.
await evaluate('new Promise(resolve=>setTimeout(resolve,400))')
const hoverDesktop=await evaluate(`(()=>{
 const actions=document.querySelector('.actions'),style=getComputedStyle(actions)
 return {position:style.position,opacity:style.opacity,
  priceRight:getComputedStyle(document.querySelector('td.price')).right}
})()`)
check('hover-only actions overlay prices on desktop',hoverDesktop.position==='absolute'&&hoverDesktop.opacity==='0'&&hoverDesktop.priceRight==='0px',JSON.stringify(hoverDesktop))

// Price before genre tags reorders the columns and unpins the price.
const priceFirst=await evaluate(`(async()=>{
 document.querySelector('#price-first').click()
 await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
 const row=document.querySelector('tbody tr')
 const on={head:[...document.querySelectorAll('thead th')].map(th=>th.textContent).join('|'),
  orderCorrect:[...document.querySelectorAll('tbody tr')].every(r=>r.cells[1].classList.contains('price')&&r.cells[2].querySelector('.tags')),
  priceStatic:getComputedStyle(document.querySelector('td.price')).position==='static',
  actionsSticky:getComputedStyle(document.querySelector('tbody td:last-child')).position==='sticky',
  priced:row.cells[1].textContent.trim().length>0}
 document.querySelector('#price-first').click()
 await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
 const off={restored:[...document.querySelectorAll('tbody tr')].every(r=>r.cells[2].classList.contains('price')&&r.cells[1].querySelector('.tags')),
  stickyAgain:getComputedStyle(document.querySelector('td.price')).position==='sticky'}
 return {on,off}
})()`)
check('price-before-tags reorders header and rows and unpins the price',
 priceFirst.on.orderCorrect&&priceFirst.on.priceStatic&&priceFirst.on.actionsSticky&&priceFirst.on.priced&&
 priceFirst.on.head==='Release|Price|Genre tags|Actions'&&priceFirst.off.restored&&priceFirst.off.stickyAgain,JSON.stringify(priceFirst))
await evaluate(`document.querySelector('input[name=uiSize][value="1.9"]').click()`)
await emulate(701)
const zoomedMobile=await evaluate(`(()=>{
 const style=getComputedStyle(document.querySelector('.actions'))
 return {rows:getComputedStyle(document.querySelector('tbody tr')).display,
  actionsPosition:style.position,actionsOpacity:style.opacity,
  short:document.documentElement.classList.contains('short-viewport'),
  dropHidden:getComputedStyle(document.querySelector('.drop')).display==='none',
  overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth)}
})()`)
check('XL interface uses mobile rows at 701px',zoomedMobile.rows==='grid',JSON.stringify(zoomedMobile))
check('zoomed mobile rows keep actions visible',zoomedMobile.actionsPosition==='static'&&zoomedMobile.actionsOpacity==='1',JSON.stringify(zoomedMobile))
check('XL interface applies the short viewport layout',zoomedMobile.short&&zoomedMobile.dropHidden,JSON.stringify(zoomedMobile))
check('XL interface avoids horizontal overflow at 701px',zoomedMobile.overflow===0,`overflow ${zoomedMobile.overflow}`)
await evaluate(`document.querySelector('input[name=uiSize][value="1"]').click()`)
await evaluate(`document.querySelector('#hover-actions').click()`)

await emulate(390)
const narrow=await evaluate(`(()=>{
 return {controls:getComputedStyle(document.querySelector('#scroll-controls')).display,
  iframeWidth:document.querySelector('#player iframe').offsetWidth,
  overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth)}
})()`)
check('scroll controls hidden under full-width floating queue',narrow.controls==='none',narrow.controls)
check('player iframe usable at 390px',narrow.iframeWidth>200,`iframe ${narrow.iframeWidth}px`)
check('no horizontal overflow at 390px',narrow.overflow===0,`overflow ${narrow.overflow}`)

// Tight spacing
await emulate(1440)
const tight=await evaluate(`(()=>{
 const field=document.querySelector('.tools .field')
 const normal=field.offsetHeight
 document.documentElement.classList.add('tight')
 const compact=field.offsetHeight
 const padding=getComputedStyle(field).paddingLeft
 document.documentElement.classList.remove('tight')
 return {normal,compact,padding}
})()`)
check('tight mode compacts search controls',tight.normal===44&&tight.compact===38&&tight.padding==='10px',JSON.stringify(tight))

// Search row end spacing
const insetMeasure=`const zoom=parseFloat(getComputedStyle(document.documentElement).zoom)||1
 const tools=document.querySelector('.tools'),section=tools.parentElement
 const measure=()=>({left:Math.round((tools.getBoundingClientRect().left-section.getBoundingClientRect().left)/zoom*10)/10,
  right:Math.round((section.getBoundingClientRect().right-tools.getBoundingClientRect().right)/zoom*10)/10})`
await emulate(1440)
const wideTools=await evaluate(`(()=>{
 ${insetMeasure}
 const plain=measure()
 document.documentElement.classList.add('tight')
 const tight=measure()
 document.documentElement.classList.remove('tight')
 return {plain,tight}
})()`)
check('wide layout insets the search row ends',wideTools.plain.left>18&&wideTools.plain.left<34&&
 Math.abs(wideTools.plain.left-wideTools.plain.right)<1&&wideTools.tight.left===8,JSON.stringify(wideTools))
await emulate(900)
const narrowTools=await evaluate(`(()=>{${insetMeasure};return measure()})()`)
check('narrow layout keeps the search row ends flush',narrowTools.left===8&&narrowTools.right===8,JSON.stringify(narrowTools))
await emulate(1440)

const tightHeader=await evaluate(`(()=>{
 const top=document.querySelector('.top'),field=document.querySelector('form .field'),tagline=document.querySelector('.brand-text small'),brand=document.querySelector('.brand svg')
 const zoom=parseFloat(getComputedStyle(document.documentElement).zoom)||1
 const measure=()=>{
  const header=document.querySelector('header').getBoundingClientRect(),source=document.querySelector('#source').getBoundingClientRect()
  return {bar:top.offsetHeight,field:field.offsetHeight,tagline:getComputedStyle(tagline).display,logo:brand.getBoundingClientRect().height,
   gapAboveSource:Math.round((source.top-header.bottom)/zoom*10)/10,
   layoutMargin:getComputedStyle(document.querySelector('.layout')).marginTop,toolsMargin:getComputedStyle(document.querySelector('.tools')).marginTop}
 }
 const full=measure()
 document.documentElement.classList.add('tight')
 const tight=measure()
 document.documentElement.classList.remove('tight')
 return {full,tight}
})()`)
check('tight mode slims the header and drops the tagline',tightHeader.tight.bar===38&&tightHeader.tight.field===32&&
 tightHeader.tight.tagline==='none'&&tightHeader.full.bar===60&&tightHeader.full.tagline!=='none'&&
 tightHeader.tight.logo<tightHeader.full.logo,JSON.stringify(tightHeader))
check('default spacing closes in on the search row',tightHeader.full.gapAboveSource===10&&tightHeader.full.layoutMargin==='10px'&&
 tightHeader.full.toolsMargin==='8px',JSON.stringify(tightHeader.full))
const foldedBar=await evaluate(`(()=>{
 const html=document.documentElement,fold=document.querySelector('#fold')
 const measure=()=>parseFloat(getComputedStyle(fold).paddingTop)
 const plain=measure()
 html.classList.add('folded')
 const foldedOnly=measure()
 html.classList.add('tight')
 const foldedTight=measure()
 html.classList.remove('folded','tight')
 return {plain,foldedOnly,foldedTight}
})()`)
check('tight folded Buy next bar slims its inner vertical edges',foldedBar.foldedOnly===10&&foldedBar.foldedTight===6,JSON.stringify(foldedBar))

const tagBalance=await evaluate(`(async()=>{
 const zoom=parseFloat(getComputedStyle(document.documentElement).zoom)||1
 const box=document.querySelector('tbody .tags')
 box.innerHTML=['Electronic','House','Jazz'].map(text=>'<span class="tag">'+text+'</span>').join('')
 const originals=[...box.querySelectorAll('.tag,.more')]
 for (let round=0;round<3;round++) for (const chip of originals) box.appendChild(chip.cloneNode(true))
 box.style.width='300px'
 fitColumns()
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(resolve,120))))
 const measure=()=>{
  const left=box.getBoundingClientRect().left,lines=new Map()
  for (const chip of [...box.querySelectorAll('.tag,.more')]) {
   const key=Math.round(chip.getBoundingClientRect().top/zoom)
   lines.set(key,Math.max(lines.get(key)||0,(chip.getBoundingClientRect().right-left)/zoom))
  }
  return [...lines.values()]
 }
 const balanced=measure()
 const breaks=box.querySelectorAll('br.tag-break').length
 for (const br of box.querySelectorAll('br.tag-break')) br.remove()
 box.style.textWrap='wrap'
 const greedy=measure()
 box.style.textWrap=''
 box.style.width=''
 ;[...box.querySelectorAll('.tag,.more')].slice(originals.length).forEach(chip=>chip.remove())
 box.innerHTML=tagList(items[0].tags)
 fitColumns()
 const ratio=widths=>Math.min(...widths)/Math.max(...widths)
 return {balanced:balanced.map(Math.round),greedy:greedy.map(Math.round),balancedRatio:ratio(balanced),greedyRatio:ratio(greedy),
  display:getComputedStyle(box).display,wrap:getComputedStyle(box).textWrap,lines:balanced.length,breaks}
})()`)
check('wrapped genre tags balance their lines',tagBalance.display==='block'&&tagBalance.wrap==='balance'&&tagBalance.lines>1&&
 tagBalance.breaks===tagBalance.lines-1&&tagBalance.balancedRatio>0.75&&tagBalance.balancedRatio>tagBalance.greedyRatio+0.1,JSON.stringify(tagBalance))

const themeRing=await evaluate(`(()=>{
 const ember=document.querySelector('#theme input[value=""]'),ocean=document.querySelector('#theme input[value="ocean"]')
 ocean.click()
 const label=ocean.closest('label'),dot=getComputedStyle(label,'::before')
 // Chromium resolves border widths divided by interface zoom; multiply them back.
 const zoom=parseFloat(getComputedStyle(document.documentElement).zoom)||1
 const width=parseFloat(dot.width),border=parseFloat(dot.borderLeftWidth)*zoom
 const borders=[dot.borderTopWidth,dot.borderRightWidth,dot.borderBottomWidth,dot.borderLeftWidth].map(value=>parseFloat(value)*zoom)
 const result={zoom,width,height:parseFloat(dot.height),border,uniform:borders.every(value=>Math.abs(value-borders[0])<0.01),
  inner:width-2*border,shadow:dot.boxShadow,clip:dot.backgroundClip,alpha:parseFloat(dot.borderLeftColor.split(',')[3]||'1'),
  sameColour:getComputedStyle(label).backgroundColor===dot.backgroundColor}
 ember.click()
 return result
})()`)
check('selected theme swatch centres its separating ring',themeRing.sameColour&&themeRing.width===12&&themeRing.height===12&&
 themeRing.uniform&&Math.abs(themeRing.border-2)<0.01&&Math.abs(themeRing.inner-8)<0.02&&themeRing.shadow==='none'&&
 themeRing.clip==='padding-box'&&themeRing.alpha>=0.5,JSON.stringify(themeRing))

// Check rendered colours rather than the custom property's CSS expression.
const dark=await evaluate(`(()=>{
 const root=document.documentElement,row=document.querySelector('tr.queued')
 root.classList.add('dark')
 const colours=[...document.querySelectorAll('#theme input')].map(input=>{
  root.dataset.theme=input.value
  return [getComputedStyle(row).backgroundColor,getComputedStyle(row.querySelector('.ordernum')).color]
 })
 root.dataset.theme=''
 root.classList.remove('dark')
 return colours
})()`)
check('dark queued rows and position numbers follow each theme',
 [0,1].every(i=>new Set(dark.map(pair=>pair[i])).size===dark.length),JSON.stringify(dark))

const reuse=await evaluate(`(()=>{
 const body=document.querySelector('tbody'),first=body.rows[0],last=body.rows[body.rows.length-1]
 const toggle=first.querySelector('[data-action=toggle]'),cover=last.querySelector('img')
 const mutations=new MutationObserver(()=>{})
 mutations.observe(body,{childList:true})
 toggle.focus()
 toggle.click()
 const queued=first.classList.contains('queued') && toggle.textContent==='5'
 const focused=document.activeElement===toggle
 toggle.click()
 const stable=!mutations.takeRecords().length && !first.classList.contains('queued')
 mutations.disconnect()
 const sort=document.querySelector('#sort'),search=document.querySelector('#search')
 sort.value='old'
 sort.dispatchEvent(new Event('change'))
 const sorted=body.rows[0]===last
 search.value='Head First'
 search.dispatchEvent(new Event('input'))
 const filtered=body.rows[0]===first && !last.isConnected
 search.value=''
 search.dispatchEvent(new Event('input'))
 sort.value='recent'
 sort.dispatchEvent(new Event('change'))
 localStorage.removeItem('wishcrate:plan')
 return {queued,focused,stable,sorted,filtered,reused:body.rows[body.rows.length-1].querySelector('img')===cover}
})()`)
check('queue edits preserve table nodes and focus',reuse.queued&&reuse.focused&&reuse.stable,JSON.stringify(reuse))
check('sorting and filtering reuse release rows and artwork',reuse.sorted&&reuse.filtered&&reuse.reused,JSON.stringify(reuse))

await evaluate(`document.querySelector('tbody [data-action=toggle]').focus()`)
await press('ArrowDown',40)
check('Down focuses the same action on the next release',await evaluate(`document.activeElement.matches('[data-action=toggle]') &&
 document.activeElement.closest('tr').sectionRowIndex===1 && document.activeElement.getAttribute('aria-label').includes(document.querySelectorAll('tbody tr')[1].querySelector('.meta a').textContent)`))
await press('ArrowUp',38)
await press('Enter',13)
check('keyboard queue edits announce the release and preserve focus',await evaluate(`document.activeElement.closest('tr')?.classList.contains('queued') &&
 document.querySelector('#plan-status').textContent.includes('Head First')`))
await evaluate(`document.querySelector('#list .entry:last-child').focus()`)
await press('ArrowUp',38)
check('keyboard reordering follows the moved release',await evaluate(`document.activeElement===document.querySelector('#list').children[document.querySelector('#list').children.length-2] &&
 document.activeElement.getAttribute('aria-label').includes('Head First')`))
check('queue entries and controls expose release names',await evaluate(`document.activeElement.getAttribute('aria-label').includes('Head First by Akuratyde') &&
 document.activeElement.querySelector('[data-action=toggle]').getAttribute('aria-label').includes('Remove Head First')`))
await evaluate(`document.activeElement.querySelector('[data-action=toggle]').focus()`)
await press('Enter',13)
check('removing a queue item leaves focus on its neighbour',await evaluate(`document.activeElement===document.querySelector('#list .entry:last-child [data-action=toggle]')`))
await evaluate(`document.querySelector('#hide').click();document.querySelector('tbody [data-action=skip]').focus()`)
await press('Enter',13)
check('hiding a skipped row keeps the next skip button focused',await evaluate(`document.activeElement===document.querySelector('tbody [data-action=skip]') &&
 document.activeElement.getAttribute('aria-label').includes(document.activeElement.closest('tr').querySelector('.meta a').textContent)`))
await evaluate(`document.querySelector('#hide').click();localStorage.removeItem('wishcrate:plan')`)
await reload()

const filtered=await evaluate(`(()=>{
 const search=document.querySelector('#search')
 search.value='Head First'
 search.dispatchEvent(new Event('input'))
 return document.querySelectorAll('tbody tr').length===1 && document.querySelector('#player-next').disabled
})()`)
check('filtering updates player navigation',filtered)

// Start with the old localStorage layout, then let startup migrate the cache
// and merge the per-user plan into the shared one.
await evaluate(`(()=>{
 const item={id:'a123',title:'Offline',artist:'Test',url:'https://example.bandcamp.com/album/test'}
 localStorage.setItem('wishcrate:list:offline',JSON.stringify([item]))
 localStorage.setItem('wishcrate:avatar:offline','0')
 localStorage.setItem('wishcrate:list:empty','[]')
 localStorage.setItem('wishcrate:avatar:empty','0')
 localStorage.setItem('wishcrate:plan:offline',JSON.stringify({queue:['a123'],skipped:['t456'],hide:true}))
 localStorage.removeItem('wishcrate:plan')
})()`)
await reload()
check('cache migration moves lists and legacy plans merge into the shared plan',await evaluate(`(async()=>{
 const [list,avatar]=await cache.getMany(['list:offline','avatar:offline'])
 const plan=JSON.parse(localStorage.getItem('wishcrate:plan')||'{}')
 return list?.[0].id==='a123' && avatar===0 && !localStorage.getItem('wishcrate:list:offline')
  && !localStorage.getItem('wishcrate:plan:offline')
  && plan.queue?.[0]==='a123' && plan.hide===true && plan.skipped?.includes('t456')
})()`))
check('migration enriches queue metadata from cached lists',await evaluate(`(()=>{
 const meta=JSON.parse(localStorage.getItem('wishcrate:plan'))?.meta?.a123
 return meta?.title==='Offline' && meta.artist==='Test' && !!meta.url
})()`))
check('foreign queue entries render in other wishlists',await evaluate(`(()=>{
 const entry=document.querySelector('#list .entry')
 return entry?.textContent.includes('Offline') && entry.textContent.includes('Test')
})()`))

// Capture the actual download in the temporary profile without writing a file.
const backup=await evaluate(`(async()=>{
 const click=HTMLAnchorElement.prototype.click,create=URL.createObjectURL
 let download
 URL.createObjectURL=file=>{download=file.text().then(JSON.parse);return create(file)}
 HTMLAnchorElement.prototype.click=()=>{}
 try {document.querySelector('#export-plans').click()} finally {
  HTMLAnchorElement.prototype.click=click
  URL.createObjectURL=create
 }
 return await download
})()`)
check('export includes the shared plan and preferences but no cache',backup.version===2 && !backup.plans &&
 backup.plan.hide && backup.plan.skipped.includes('t456') && backup.plan.queue.includes('a123') &&
 backup.plan.meta?.a123?.title==='Offline' && backup.appearance.uiSize===1)
await evaluate(`(()=>{
 window.__restoreTrace=[]
 document.querySelector('#restore').addEventListener('close',()=>window.__restoreTrace.push('close'))
})()`)
async function previewBackup(data) {
 await evaluate(`(async()=>{
  const files=new DataTransfer()
  files.items.add(new File([${JSON.stringify(JSON.stringify(data))}],'plans.json'))
  const input=document.querySelector('#backup-file')
  document.querySelector('#appearance').showPopover()
  input.files=files.files
  window.__restoreTrace?.push('preview-start')
  await input.onchange({target:input})
  window.__restoreTrace?.push('preview-end incoming:'+(typeof incoming==='object'&&incoming?'set':'null'))
 })()`)
}
await previewBackup({...backup,plan:{...backup.plan,queue:['bad-id']}})
check('malformed import rejected before preview',await evaluate(`!document.querySelector('#restore').open && !document.querySelector('#backup-status').hidden`))
await evaluate(`document.querySelector('#appearance').hidePopover()`)
await previewBackup(backup)
check('restore preview can be cancelled',await evaluate(`(()=>{
 const open=document.querySelector('#restore').open
 document.querySelector('#cancel-restore').click()
 return open && !document.querySelector('#restore').open
})()`))
check('quota failure rolls back earlier plan writes',await evaluate(`(()=>{
 const original=Storage.prototype.setItem
 const key='wishcrate:plan',before=localStorage.getItem(key)
 Storage.prototype.setItem=function(k,v){
  if(k==='wishcrate:appearance') throw new DOMException('Full','QuotaExceededError')
  original.call(this,k,v)
 }
 try {
  restoreBackup({plan:{queue:[],skipped:[],hide:false,meta:{}},appearance:{},currency:''},true)
  return false
 } catch {return localStorage.getItem(key)===before}
 finally {Storage.prototype.setItem=original}
})()`))
await evaluate(`localStorage.setItem('wishcrate:plan','{"queue":["t99"],"skipped":[],"hide":false,"meta":{}}')
 localStorage.setItem('wishcrate:currency','"EUR"')`)
await previewBackup(backup)
await evaluate(`window.__restoreTrace?.push('apply incoming:'+(typeof incoming==='object'&&incoming?'set':'null'))
document.querySelector('#apply-restore').click()`)
await waitFor(`document.readyState==='complete' && !document.querySelector('#restore')?.open &&
 document.querySelectorAll('tbody tr').length===12 && document.querySelector('#currency').value===${JSON.stringify(backup.currency)}`)
check('confirmed restore replaces the shared plan and recovers preferences',
 await evaluate(`read('plan').queue.includes('a123') && !read('plan').queue.includes('t99') && read('currency')===${JSON.stringify(backup.currency)}`))

// Simulate a detail outage without relying on Bandcamp or a live fan.
await evaluate(`(()=>{
 const realFetch=window.fetch
 window.fetch=(url,...args)=>String(url).startsWith('/api/details?')
  ? Promise.resolve(Response.json({error:'Unavailable'},{status:502})) : realFetch(url,...args)
 document.querySelector('#name').value='offline'
 document.querySelector('form').requestSubmit()
})()`)
await waitFor(`!document.querySelector('#retry-failed').hidden`)
check('detail failure text explains prices and tags plainly',await evaluate(`document.querySelector('#retry-failed').textContent==='Retry loading prices and tags for 1 release' &&
 document.querySelector('tbody .price span')?.title==='Price and tags failed to load'`))
check('selecting a wishlist keeps the address clean and exposes a share link',await evaluate(`(()=>{
 const link=document.querySelector('#permalink')
 return !location.search && !link.hidden && link.search==='?user=offline' &&
  link.getBoundingClientRect().left>document.querySelector('#refresh').getBoundingClientRect().right
})()`))
check('redrawing a failed list keeps Retry visible',await evaluate(`(()=>{
 document.querySelector('#sort').dispatchEvent(new Event('change'))
 return document.querySelector('#retry-failed').getClientRects().length>0
})()`))
await evaluate(`(()=>{
 document.querySelector('#name').value='empty'
 document.querySelector('form').requestSubmit()
})()`)
await waitFor(`document.querySelector('#player').hidden && !document.querySelector('tbody tr')`)
check('an empty wishlist closes the previous player',await evaluate(`document.querySelector('#empty').textContent.includes('empty')`))

const cancelled=await evaluate(`(async()=>{
 const requests=[],aborted=[]
 const realFetch=window.fetch
 window.fetch=(url,options)=>{
  if(!url.startsWith('/api/')) return realFetch(url,options)
  if(url.startsWith('/api/wishlist?name=paged')) return Promise.resolve(Response.json({items:[],next:'token',fan:1,total:1}))
  const path=url.split('?')[0]
  requests.push(path)
  return new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>{
   aborted.push(path)
   reject(options.signal.reason)
  },{once:true}))
 }
 async function started(path){
  for(let n=0;n<100&&!requests.includes(path);n++)await new Promise(resolve=>setTimeout(resolve,10))
 }
 try {
  const first=load('pending')
  await started('/api/wishlist')
  const second=load('paged')
  await started('/api/more')
  await load('offline')
  await started('/api/details')
  await load('')
  await Promise.all([first,second])
  return {aborted,rows:document.querySelectorAll('tbody tr').length,notice:document.querySelector('#notice').textContent}
 } finally {window.fetch=realFetch}
})()`)
check('switching lists cancels obsolete wishlist, pagination and detail requests',
 cancelled.aborted.join(',')==='/api/wishlist,/api/more,/api/details'&&cancelled.rows===12&&!cancelled.notice,JSON.stringify(cancelled))

check('the demo hides the wishlist link',await evaluate(`document.querySelector('#permalink').hidden`))
await send('Page.navigate',{url:ORIGIN+'/?user=empty'})
await waitFor(`document.querySelector('#permalink')?.search==='?user=empty'`)
await evaluate(`document.querySelector('#demo').click()`)
await waitFor(`document.querySelectorAll('tbody tr').length===12`)
check('leaving a shared wishlist removes its username',await evaluate(`!location.search`))
await evaluate(`document.querySelector('[data-action=return]').click()`)
await waitFor(`!document.querySelector('#permalink').hidden`)
// Spy on the traversal itself: if forward ever stalls in CI again, the
// timeout probe's hist and pops fields say whether the browser moved at
// all, and whether the app heard about it.
await evaluate(`window.__popSpy=[]
addEventListener('popstate',()=>window.__popSpy.push('pop:'+JSON.stringify(history.state)))
const origReplace=history.replaceState.bind(history)
history.replaceState=(state,...rest)=>{window.__popSpy.push('replace:'+JSON.stringify(state));return origReplace(state,...rest)}`)
await evaluate('history.back()')
await waitFor(`document.querySelector('#permalink').hidden`)
await evaluate('history.forward()')
await waitFor(`!document.querySelector('#permalink').hidden`)
check('history restores a selection without exposing its username in the address',
 await evaluate(`!location.search && document.querySelector('#permalink').search==='?user=empty'`))

check('no browser exceptions',exceptions.length===0,exceptions.join(' | '))
check('no security or CSP violations',securityLogs.length===0,securityLogs.join(' | '))
console.log(`\n${passed} passed, ${failed} failed`)
cleanup()
process.exit(failed?1:0)
