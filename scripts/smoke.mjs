#!/usr/bin/env node
// Dependency-free layout smoke test. Starts the Python server if needed,
// drives headless Chromium over CDP against the deterministic demo list,
// then exits non-zero if any check fails.
// Usage: node scripts/smoke.mjs

import {spawn} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const ORIGIN='http://127.0.0.1:8765'
const CHROME=process.env.CHROMIUM_BIN||'chromium'
const port=20000+Math.floor(Math.random()*20000)
const profile=mkdtempSync(join(tmpdir(),'wishcrate-smoke-'))
let server,browser,ws,nextId=0
const pending=new Map()
const exceptions=[]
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

async function probe() {
  try { return (await fetch(ORIGIN,{signal:AbortSignal.timeout(2000)})).ok }
  catch { return false }
}
if (!await probe()) {
  server=spawn('python3',['server.py'],{cwd:new URL('..',import.meta.url).pathname,stdio:'ignore'})
  const start=Date.now()
  while (Date.now()-start<10000) {
    if (await probe()) break
    await new Promise(r=>setTimeout(r,200))
  }
  if (!await probe()) {
    console.error('Could not start server.py on port 8765')
    cleanup()
    process.exit(2)
  }
}

browser=spawn(CHROME,[
  '--headless=new','--no-first-run','--disable-session-crashed-bubble',
  '--hide-crash-restore-bubble','--disable-gpu',`--remote-debugging-port=${port}`,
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
  throw new Error('Timed out waiting for '+expression)
}
async function emulate(width,height=850) {
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<701})
  await send('Emulation.setEmulatedMedia',{features:[{name:'hover',value:'hover'},{name:'pointer',value:'fine'}]})
  await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
}
async function reload() {
  await send('Page.navigate',{url:ORIGIN+'/'})
  await waitFor('document.readyState==="complete" && document.querySelectorAll("tbody tr").length===11')
  await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
}
async function setAppearance(appearance) {
  await evaluate(`localStorage.setItem('wishcrate:appearance',${JSON.stringify(JSON.stringify({uiSize:1,...appearance}))});true`)
  await reload()
}

await send('Runtime.enable')
await send('Page.enable')
await emulate(1440)
await reload()
// Pin the interface size to Small so zoom scaling does not distort measurements
await evaluate(`document.querySelector('#ui-size input[value="1"]').click();true`)
await reload()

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
check('demo renders 11 rows',base.rows===11,`got ${base.rows}`)
check('default placement is floating with fixed queue',base.placement==='floating'&&base.queuePosition==='fixed',JSON.stringify(base))
check('floating move handle visible',base.handleVisible)
check('queue starts 64px from bottom',base.bottom===64,`got ${base.bottom}`)
check('retry button hidden without failures',base.retryHidden)
check('details button hidden when nothing missing',base.detailsHidden)
check('light accent-deep passes contrast',base.lightDeep==='#bf3f0f',base.lightDeep)
check('player uses 4px vertical padding',base.playerPadding==='4px',base.playerPadding)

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

// An open player lifts the lower clamp when it overlaps the queue horizontally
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

// Wide toggle changes width in floating placement
const widths=await evaluate(`(()=>{
 const main=document.querySelector('main.wrap')
 document.documentElement.classList.add('wide')
 const wide=main.offsetWidth
 document.documentElement.classList.remove('wide')
 const narrow=main.offsetWidth
 return {wide,narrow}
})()`)
check('Wider wishlist table changes width while floating',widths.wide>widths.narrow,JSON.stringify(widths))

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
await setAppearance({placement:'floating',folded:true,floatBottom:64})
const folded=await evaluate(`(()=>{
 const q=document.querySelector('#queue')
 return {handleHidden:getComputedStyle(document.querySelector('#queue-move')).display==='none',
  position:getComputedStyle(q).position,row:getComputedStyle(q).gridRowStart,
  inlineCleared:q.style.bottom===''}
})()`)
check('folded strip hides handle and clears floating position',folded.handleHidden&&folded.inlineCleared,JSON.stringify(folded))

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
check('floating queue stays fixed on mobile',mobile.queueFixed)
check('scroll controls available at 650px',mobile.controls==='flex',mobile.controls)
check('player title hidden and iframe usable on mobile',mobile.titleHidden&&mobile.iframeWidth>400,JSON.stringify(mobile))
check('no horizontal overflow at 650px',mobile.overflow===0,`overflow ${mobile.overflow}`)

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

// Dark mode accent variable
const dark=await evaluate(`(()=>{
 document.documentElement.classList.add('dark')
 const deep=getComputedStyle(document.documentElement).getPropertyValue('--accent-deep').trim()
 document.documentElement.classList.remove('dark')
 return deep
})()`)
check('dark mode lightens accent text',dark==='#ff9b73',dark)

check('no browser exceptions',exceptions.length===0,exceptions.join(' | '))
console.log(`\n${passed} passed, ${failed} failed`)
cleanup()
process.exit(failed?1:0)
