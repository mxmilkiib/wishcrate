const $ = selector => document.querySelector(selector)
const paths = {
  bc: '<path fill="#1da0c3" stroke="none" d="M0 19 7 5h17l-7 14z"/>',
  arrow: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 5 2.2Q12 12 12 14m0 3h.01"/>',
  search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  sliders: '<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
  sort: '<path d="M7 20V4L3 8m4-4 4 4m6-4v16l4-4m-4 4-4-4"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  x: '<path d="m6 6 12 12M6 18 18 6"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  external: '<path d="M5 19 19 5M6 5h13v13"/>',
  skip: '<path d="M3 3l18 18M9 5.5C15 4 20 9 22 12l-3 4m-3 2C9 21 4 16 2 12l3-4m5 2a3 3 0 0 0 4 4"/>',
  show: '<path d="M2 12Q12-2 22 12Q12 26 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  refresh: '<path d="M20 10a8 8 0 1 0 0 5m0-11v6h-6"/>',
  link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2"/>',
  play: '<circle cx="12" cy="12" r="10"/><path fill="currentColor" stroke="none" d="M10 8.5v7l6-3.5z"/>',
  prev: '<path fill="currentColor" stroke="none" d="M16 6v12l-9-6z"/><path stroke-width="2.4" d="M7 6v12"/>',
  next: '<path fill="currentColor" stroke="none" d="M8 6v12l9-6z"/><path stroke-width="2.4" d="M17 6v12"/>',
  grip: [5,12,19].map(y => `<path stroke-width="3.6" d="M8 ${y}h.01M16 ${y}h.01"/>`).join(''),
  move: '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>'
}
const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[key]}</svg>`
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon))
for (const shortcut of document.querySelectorAll('.shortcut')) {
  shortcut.onclick=()=>$(shortcut.dataset.focus).focus()
}

const samples = [
  ['Head First','Akuratyde',1044798647,'modernconveniences/album/head-first','170,electronic,idm,atmospheric drum & bass,autonomic,dnb,drum & bass,electronica,experimental,glitch,jungle,California',12],
  ['Plasticman Remastered (Deluxe Edition)','Plastician',3588195683,'plastician/album/plasticman-remastered-deluxe-edition','beats,electronic,experimental,grime,wave,bass music,classic grime,plastician,plasticman,rap,remastered,remasters,retro,vintage,vinyl,Croydon',12,'GBP'],
  ['EXTENDED - DJ Sliink (Football Anthem)','DJ Sliink',3245189683,'djsliink/track/extended-dj-sliink-football-anthem','dj sliink,electronic,extended mix,jersey club,anthem,football,jersey club music,r&b hip hop soul,remix,sports,sports music,Newark',4],
  ['Flaming June','BT',1319172505,'songsofbt/album/flaming-june','dance,experimental,edm,trance,Seattle',7,'EUR'],
  ['Ahuacatl','Electrocado',4139701068,'electrocado/track/ahuacatl','electronic,electronica,glitch hop,idm,psytrance,australia,breaks,dubstep,electro,electrocado,glitch,mr. bill,ryanosaurus rex,sydney,Sydney',0],
  ['Tell Me What You Want (Spice Girls - Wannabe RMX)','POLO LILLI',3232130581,'polo-lilli/track/tell-me-what-you-want-spice-girls-wannabe-rmx','160,drum & bass,electronic,bass,bass music,bmore club,breakbeat,breaks,footwork,jungle,Bristol',0,'GBP'],
  ['The Fall Of Math (deluxe edition)','65daysofstatic',3880701155,'birdsrobe/album/the-fall-of-math-deluxe-edition','65daysofstatic,alternative,math rock,post metal,post rock,progressive,electronica,retreat retreat,the fall of math,Sydney',15,'AUD'],
  ['Eyes Of Madness','Lostsoundbytes',606032228,'lifeformsrec/album/eyes-of-madness','electronic,experimental,techno,acid,ambient,dub,dubstep,electro,Glasgow',8,'GBP'],
  ['In and Out EP','Impérieux',1545126229,'macrorec/album/in-and-out-ep','acoustic,bass,bulgaria,electronic,experimental,house,techno,bass music,Berlin',8,'EUR'],
  ['Charlie B - Little Man 160 Rework','Charlie B',453896070,'charliebsounds/track/charlie-b-little-man-160-rework','160,drum & bass,electronic,footwork jungle,breaks,dnb,drum and bass,dubstep ukg garage,footwork,halftime,jungle,rave,Manchester',0,'GBP'],
  ['the audient void','iszoloscope',4239679513,'ant-zen/album/the-audient-void','electronic,act189,ambient,ant-zen,breakcore,electronica,industrial,iszoloscope,rhythmic noise,techno,Lappersdorf',8.8,'EUR'],
  ['Green Boson E.P.','Rapture 4D & Gloomy',2479317746,'rapture4dgloomy/album/green-boson-e-p','electronic,dubstep,experimental,grime,wave,witch house,United Kingdom',4,'GBP']
].map(([title,artist,art,path,tags,price,currency='USD'],i) => ({
  id:['a533431769','a312948975','t438181214','a985563484','t1020888406','t1109542170','a1161923255','a1902707586','a3442332609','t2391810483','a2645539585','a360243932'][i],
  title,artist,art,url:`https://${path.replace('/','.bandcamp.com/')}`,
  tags:tags.split(','),price,currency
}))

const esc = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const unsaved=new Map()
const read = key => {
  if (unsaved.has(key)) return JSON.parse(unsaved.get(key))
  try { return JSON.parse(localStorage.getItem('wishcrate:'+key)) }
  catch { return null }
}
function notice(text='') {
  $('#notice').hidden = !text
  $('#notice').textContent = text
}
function save(key, data) {
  const raw=JSON.stringify(data)
  try {
    localStorage.setItem('wishcrate:'+key,raw)
    unsaved.delete(key)
  } catch {
    unsaved.set(key,raw)
    notice('Browser storage unavailable. Export a backup in View before leaving.')
  }
}
const relativeTime=new Intl.RelativeTimeFormat('en')
function publicationAge(elapsed) {
  const [unit,size]=[['day',864e5],['hour',36e5],['minute',6e4],['second',1e3]].find(([,size])=>elapsed>=size)||['second',1e3]
  const amount=Math.floor(elapsed/size)
  return amount?relativeTime.format(-amount,unit):'just now'
}
function updatePublished() {
  const element=$('#published')
  element.removeAttribute('datetime')
  if (['localhost','127.0.0.1','::1','[::1]'].includes(location.hostname)) {
    element.textContent='- not published'
    element.title='This page is being served locally.'
    return
  }
  const published=Date.parse(document.lastModified)
  if (!Number.isFinite(published)) {
    element.textContent='- publish time unavailable'
    return
  }
  const elapsed=Math.max(0,Date.now()-published)
  const stamp=new Date(published)
  element.textContent=`published ${publicationAge(elapsed)}`
  element.dateTime=stamp.toISOString()
  element.title=`Published ${stamp.toUTCString()}`
}
updatePublished()
setInterval(updatePublished,15000)
let user, items, queue, skipped, byId, dragging, loadingAll, listController, switching
let meta={}
const appearance=read('appearance')||{}
let interfaceZoom=1
const placement=$('#queue-position')
const savedPlacement=[...placement.elements].find(input=>input.value===appearance.placement)
if (savedPlacement) savedPlacement.checked=true
$('.layout').dataset.placement=document.documentElement.dataset.placement=placement.querySelector(':checked').value
placement.onchange=event=>{
  $('.layout').dataset.placement=document.documentElement.dataset.placement=appearance.placement=event.target.value
  save('appearance',appearance)
  fitColumns()
  applyFloatBottom()
  updateScrollControls()
}
function updateScrollControls() {
  const queuePanel=$('#queue'),layout=$('.layout')
  const pinned=!!appearance.folded&&layout.getBoundingClientRect().top<=0
  queuePanel.classList.toggle('pinned',pinned)
  if (pinned) {
    const targetRight=document.documentElement.clientWidth-12*interfaceZoom
    queuePanel.style.marginRight=`${(layout.getBoundingClientRect().right-targetRight)/interfaceZoom}px`
  } else queuePanel.style.marginRight=''
  const atTop=scrollY<=1,atBottom=scrollY+innerHeight>=document.documentElement.scrollHeight-1
  $('#to-top').hidden=atTop
  $('#to-bottom').hidden=atBottom
  $('#scroll-controls').hidden=atTop&&atBottom
}
const floatHandle=$('#queue-move')
function floatingActive() {
  return !appearance.folded && document.documentElement.dataset.placement==='floating'
}
function floatLimits() {
  const edge=12
  let min=edge
  const player=$('#player')
  if (player && !player.hidden) {
    // Reserve the player row for playback and page navigation.
    min=player.offsetHeight+8
  }
  // Viewport and pointer coordinates include zoom; CSS bottom does not.
  return {min,max:Math.max(min,Math.floor(innerHeight/interfaceZoom)-$('#queue').offsetHeight-edge)}
}
function clampFloatBottom(value) {
  const {min,max}=floatLimits()
  return Math.min(Math.max(value,min),max)
}
function setFloatBottom(bottom) {
  $('#queue').style.bottom=bottom+'px'
  floatHandle.setAttribute('aria-valuenow',Math.round(bottom))
  floatHandle.setAttribute('aria-valuetext',`${Math.round(bottom)} pixels from the bottom`)
}
function applyFloatBottom() {
  const queue=$('#queue')
  if (!floatingActive()) {
    queue.style.bottom=''
    return
  }
  const {min,max}=floatLimits()
  floatHandle.setAttribute('aria-valuemin',min)
  floatHandle.setAttribute('aria-valuemax',max)
  setFloatBottom(clampFloatBottom(appearance.floatBottom??64))
}
let floatDrag
floatHandle.addEventListener('pointerdown',event=>{
  if (!floatingActive() || (event.pointerType==='mouse' && event.button!==0)) return
  floatDrag={pointerId:event.pointerId,y:event.clientY,bottom:clampFloatBottom(appearance.floatBottom??64),moved:false}
  floatDrag.current=floatDrag.bottom
  floatHandle.setPointerCapture(event.pointerId)
})
floatHandle.addEventListener('pointermove',event=>{
  if (!floatDrag || event.pointerId!==floatDrag.pointerId) return
  floatDrag.current=clampFloatBottom(floatDrag.bottom+(floatDrag.y-event.clientY)/interfaceZoom)
  floatDrag.moved=true
  setFloatBottom(floatDrag.current)
})
function endFloatDrag(event) {
  if (!floatDrag || event.pointerId!==floatDrag.pointerId) return
  if (floatDrag.moved) {
    appearance.floatBottom=floatDrag.current
    save('appearance',appearance)
  }
  floatDrag=null
}
floatHandle.addEventListener('pointerup',endFloatDrag)
floatHandle.addEventListener('pointercancel',endFloatDrag)
floatHandle.addEventListener('keydown',event=>{
  if (!floatingActive()) return
  const steps={ArrowUp:24,ArrowDown:-24,PageUp:80,PageDown:-80}
  const {min,max}=floatLimits()
  const current=clampFloatBottom(appearance.floatBottom??64)
  let next
  if (event.key in steps) next=current+Math.sign(steps[event.key])*(event.shiftKey?80:Math.abs(steps[event.key]))
  else if (event.key==='Home') next=min
  else if (event.key==='End') next=max
  else return
  event.preventDefault()
  appearance.floatBottom=clampFloatBottom(next)
  save('appearance',appearance)
  applyFloatBottom()
})
let scrolling,scrollEndTimer
function noteScrolling() {
  scrolling=true
  clearTimeout(scrollEndTimer)
  scrollEndTimer=setTimeout(()=>{
    scrolling=false
    flushDetails()
  },140)
}
window.addEventListener('wheel',noteScrolling,{passive:true})
window.addEventListener('touchmove',noteScrolling,{passive:true})
window.addEventListener('scroll',()=>{
  noteScrolling()
  updateScrollControls()
},{passive:true})
window.addEventListener('resize',()=>{
  updateViewportHeightClass()
  updateScrollControls()
  applyFloatBottom()
})
window.addEventListener('storage',e=>{
  if (!byId?.size || e.key!=='wishcrate:plan') return
  const plan=read('plan')
  if (!plan) return
  applyPlan(plan)
  render()
})
new ResizeObserver(updateScrollControls).observe(document.body)
new ResizeObserver(applyFloatBottom).observe($('#queue'))
function scrollAnchor() {
  const focus=innerHeight*2/3
  let row=document.elementFromPoint(100,focus)?.closest('tbody tr')
  if (!row) for (const candidate of $('tbody').rows) {
    if (candidate.getBoundingClientRect().bottom>focus) {
      row=candidate
      break
    }
  }
  return row&&{id:row.dataset.id,top:row.getBoundingClientRect().top}
}
function preserveScroll(change) {
  const anchor=scrollAnchor()
  change()
  if (!anchor) return
  const row=$(`tbody [data-id="${anchor.id}"]`)
  if (!row) return
  const delta=row.getBoundingClientRect().top-anchor.top
  if (delta) scrollBy(0,delta)
}
$('#to-top').onclick=()=>window.scrollTo(0,0)
$('#to-bottom').onclick=()=>window.scrollTo(0,document.documentElement.scrollHeight)
function setFolded(folded) {
  document.documentElement.classList.toggle('folded',folded)
  updateScrollControls()
  applyFloatBottom()
  $('#fold').setAttribute('aria-expanded',String(!folded))
  $('#fold').title=folded?'Expand Buy next':'Collapse Buy next'
}
setFolded(!!appearance.folded)
$('#fold').onclick=()=>{
  appearance.folded=!appearance.folded
  setFolded(appearance.folded)
  save('appearance',appearance)
  fitColumns()
  if (!appearance.folded && !floatingActive()) $('#queue').scrollIntoView({block:'nearest'})
}
const viewSwitches=[...document.querySelectorAll('#appearance input[type=checkbox]:not(#hide):not(#dark)')]
function orderColumns() {
  const first=$('#price-first').checked
  const table=$('table')
  for (const row of [table.tHead.rows[0],...table.tBodies[0].rows]) {
    const price=[...row.cells].find(cell=>cell.classList.contains('price'))
    if (!price) continue
    if (first&&price.cellIndex===2) row.insertBefore(price,row.cells[1])
    else if (!first&&price.cellIndex===1) row.insertBefore(price,row.cells[3])
  }
}
function applyViewSwitch(input,value,sideEffects=true) {
  input.checked=value
  document.documentElement.classList.toggle(input.id,value)
  if (!sideEffects) return
  if (input.id==='compact-table') measuredReleases.clear()
  if (input.id==='price-first') orderColumns()
  if (['hover-actions','wide','nowrap','tight','compact-table','price-first'].includes(input.id)) fitColumns()
  if (input.id==='convert') render()
}
for (const input of viewSwitches) {
  applyViewSwitch(input,appearance[input.id]??input.defaultChecked,false)
  input.onchange=()=>{
    appearance[input.id]=input.checked
    save('appearance',appearance)
    applyViewSwitch(input,input.checked)
  }
}
orderColumns()
// Follow the browser's dark mode until the user picks a side explicitly.
const systemDark=matchMedia('(prefers-color-scheme: dark)')
function applyDark() {
  const dark=appearance.dark??systemDark.matches
  $('#dark').checked=dark
  document.documentElement.classList.toggle('dark',dark)
}
applyDark()
systemDark.onchange=()=>{ if (appearance.dark==null) applyDark() }
$('#dark').addEventListener('change',()=>{
  appearance.dark=$('#dark').checked
  save('appearance',appearance)
  applyDark()
})
const tagCount=$('#tag-count')
const savedChoice=[...tagCount.elements].find(input=>input.value===String(appearance.tagsShown))
if (savedChoice) savedChoice.checked=true
let tagLimit=Number(tagCount.querySelector(':checked').value)
tagCount.onchange=event=>{
  tagLimit=Number(event.target.value)
  appearance.tagsShown=tagLimit
  save('appearance',appearance)
  for (const row of $('tbody').rows) syncRow(byId.get(row.dataset.id))
  fitColumns()
}
const uiSize=$('#ui-size')
const savedSize=[...uiSize.elements].find(input=>input.value===String(appearance.uiSize))
if (savedSize) savedSize.checked=true
else if (appearance.uiSize!=null) uiSize.elements[0].checked=true
function updateViewportHeightClass() {
  document.documentElement.classList.toggle('short-viewport',innerHeight/interfaceZoom<600)
}
function applySize() {
  interfaceZoom=Number(uiSize.querySelector(':checked').value)
  document.documentElement.style.setProperty('--ui-size',interfaceZoom)
  updateViewportHeightClass()
  updateScrollControls()
  applyFloatBottom()
}
applySize()
uiSize.onchange=event=>{
  appearance.uiSize=Number(event.target.value)
  save('appearance',appearance)
  applySize()
  measuredReleases.clear()
  measuredPrices.clear()
  fitColumns()
}
const themePicker=$('#theme')
const savedTheme=[...themePicker.elements].find(input=>input.value===(appearance.theme??''))
if (savedTheme) savedTheme.checked=true
document.documentElement.dataset.theme=themePicker.querySelector(':checked').value
themePicker.onchange=event=>{
  document.documentElement.dataset.theme=appearance.theme=event.target.value
  save('appearance',appearance)
}
function defaultOption(group) {
  return [...group.elements].find(input=>input.defaultChecked)
}
function resetViewOptions() {
  for (const input of viewSwitches) {
    delete appearance[input.id]
    applyViewSwitch(input,input.defaultChecked,false)
  }
  delete appearance.dark
  applyDark()
  const placementOption=defaultOption(placement)
  delete appearance.placement
  placementOption.checked=true
  $('.layout').dataset.placement=document.documentElement.dataset.placement=placementOption.value
  delete appearance.folded
  delete appearance.floatBottom
  setFolded(false)
  applyFloatBottom()
  updateScrollControls()
  const tagOption=defaultOption(tagCount)
  delete appearance.tagsShown
  tagOption.checked=true
  tagLimit=Number(tagOption.value)
  const sizeOption=defaultOption(uiSize)
  delete appearance.uiSize
  sizeOption.checked=true
  applySize()
  measuredReleases.clear()
  measuredPrices.clear()
  const themeOption=defaultOption(themePicker)
  delete appearance.theme
  themeOption.checked=true
  document.documentElement.dataset.theme=themeOption.value
  const hideSkipped=$('#hide').checked
  $('#hide').checked=false
  if (items && hideSkipped) persist()
  save('appearance',appearance)
  render()
  fitColumns()
}
$('#reset-view').onclick=event=>{
  event.preventDefault()
  resetViewOptions()
}
const queuedItems = () => queue.map(id => byId.get(id))
// The plan is shared across wishlists: the local browser user carries one
// Buy next queue and one skip set no matter whose list is open. Queued
// releases snapshot their metadata so they still render when their source
// list is not open; those foreign entries join byId without joining items,
// so the table never shows them but prices and playback keep working.
function applyPlan(plan) {
  queue=[...plan.queue]
  meta=plan.meta||{}
  skipped=new Set(plan.skipped)
  $('#hide').checked=!!plan.hide
  for (const id of queue) {
    if (byId.has(id)) continue
    // Version 1 backups carry no snapshots, so those entries render with a
    // placeholder until a visit to their wishlist captures real metadata.
    byId.set(id,{id,title:'Unknown release',artist:'',art:'',url:'',...meta[id]})
  }
}
function persist() {
  if (!queue) return
  const snapshots={}
  for (const id of queue) {
    const item=byId?.get(id)
    // Placeholders have no url, so they never write themselves into meta.
    if (item?.url) snapshots[id]={title:item.title,artist:item.artist,art:item.art,url:item.url}
  }
  meta=snapshots
  save('plan',{queue,skipped:[...skipped],hide:$('#hide').checked,meta})
}
// Legacy plans were keyed per username and dropped queued releases absent
// from the open list. Merge them into the shared plan once, enriching
// snapshots from every cached list so migrated entries can render anywhere.
async function migratePlans() {
  if (read('plan')) return
  let legacy=[]
  try {
    legacy=Object.keys(localStorage)
      .filter(name=>/^wishcrate:plan:.+/.test(name)||name==='wishcrate:plan:')
      .map(name=>[name,read(name.slice('wishcrate:'.length))])
      .filter(([,plan])=>plan&&Array.isArray(plan.queue))
  } catch { return }
  if (!legacy.length) return
  const order=legacy.findIndex(([name])=>name==='wishcrate:plan:'+(read('last')||''))
  if (order>0) legacy.unshift(...legacy.splice(order,1))
  const queue=[],skipset=new Set()
  let hide=false
  const ids=new Set()
  for (const [,plan] of legacy) {
    for (const id of plan.queue) if (!ids.has(id)) { ids.add(id);queue.push(id) }
    for (const id of plan.skipped||[]) skipset.add(id)
    hide=hide||!!plan.hide
  }
  // Each legacy plan names its username, and cached lists key by the same
  // names, so the plans themselves index the enrichment sources.
  const snapshots={}
  try {
    const users=[...new Set(legacy.map(([name])=>name.slice('wishcrate:plan:'.length)).filter(Boolean))]
    const cachedLists=await cache.getMany(users.map(name=>'list:'+name))
    for (const releases of cachedLists) {
      if (!Array.isArray(releases)) continue
      for (const item of releases) {
        if (ids.has(item.id) && !snapshots[item.id] && item.title) {
          snapshots[item.id]={title:item.title,artist:item.artist,art:item.art,url:item.url}
        }
      }
    }
  } catch { /* Enrichment is best-effort; the open list fills gaps later. */ }
  save('plan',{queue,skipped:[...skipset],hide,meta:snapshots})
  for (const [name] of legacy) {
    try { localStorage.removeItem(name) } catch {}
  }
}
function makeBackup() {
  persist()
  const plan=read('plan')
  if (!plan) throw new Error('The saved plan could not be read.')
  return validateBackup({format:'wishcrate',version:2,plan,appearance,currency})
}
function backupStatus(message) {
  $('#backup-status').hidden=false
  $('#backup-status').textContent=message
}
$('#export-plans').onclick=()=>{
  try {
    const data=makeBackup()
    const file=new Blob([JSON.stringify(data,null,2)],{type:'application/json'})
    const link=document.createElement('a')
    link.href=URL.createObjectURL(file)
    link.download=`wishcrate-${new Date().toISOString().slice(0,10)}.json`
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    backupStatus(`Exported the saved plan and preferences.`)
  } catch (error) { backupStatus(error.message) }
}
const restoreDialog=$('#restore')
let incoming
$('#import-plans').onclick=()=>$('#backup-file').click()
$('#backup-file').onchange=async event=>{
  const file=event.target.files[0]
  event.target.value=''
  if (!file) return
  try {
    incoming=validateBackup(JSON.parse(await file.text()))
  } catch {
    backupStatus('Choose a valid Wishcrate JSON backup. Nothing changed.')
    return
  }
  const count=incoming.plan.queue.length+incoming.plan.skipped.length
  $('#restore-summary').textContent=count
    ? 'Review the saved plan in this backup:'
    : 'This backup contains preferences only.'
  const row=document.createElement('li')
  const action=read('plan')?'Replace':'Add'
  row.textContent=`${action} Buy next: ${incoming.plan.queue.length} queued, ${incoming.plan.skipped.length} skipped`
  $('#restore-list').replaceChildren(row)
  $('#restore-settings').checked=true
  $('#restore-settings').disabled=!count
  $('#restore-error').hidden=true
  $('#appearance').hidePopover()
  restoreDialog.showModal()
}
$('#cancel-restore').onclick=()=>restoreDialog.close()
// The close event is asynchronous: a cancel's event can arrive after a
// later preview has already reopened the dialog with fresh backup data.
restoreDialog.onclose=()=>{if (!restoreDialog.open) incoming=null}
$('#apply-restore').onclick=()=>{
  try {
    restoreBackup(incoming,$('#restore-settings').checked)
    location.reload()
  } catch (error) {
    $('#restore-error').textContent=error.message
    $('#restore-error').hidden=false
  }
}
async function api(path,params,signal) {
  const response = await fetch(`/api/${path}?${new URLSearchParams(params)}`,{signal})
  const data = await response.json()
  signal.throwIfAborted()
  if (!response.ok) {
    const error = new Error(data.error)
    error.status = response.status
    throw error
  }
  return data
}
async function showAvatar(name,photo,signal) {
  const target=$('#avatar')
  if (photo==null) {
    // Older cached lists predate profile photos. Fetch just the first page.
    try {
      photo=(await api('wishlist',{name},signal)).avatar||0
      if (signal.aborted) return
      cache.put([['avatar:'+name,photo]])
    } catch { return }
  }
  if (!photo || signal.aborted) return
  const image=new Image()
  image.alt=''
  const cancel=()=>image.removeAttribute('src')
  signal.addEventListener('abort',cancel,{once:true})
  image.onload=image.onerror=event=>{
    signal.removeEventListener('abort',cancel)
    if (event.type==='load' && !signal.aborted) target.replaceChildren(image)
  }
  image.src=`https://f4.bcbits.com/img/${String(photo).padStart(10,'0')}_41.jpg`
}
function currentWishlist() {
  const linked=new URL(location.href).searchParams.get('user')
  return linked?.trim().toLowerCase() || (history.state?.user ?? read('last') ?? '')
}
async function load(name, refresh=false, navigating=false) {
  // One lifetime for the list, all its pages, its avatar and its detail work.
  listController?.abort()
  listController=new AbortController()
  const {signal}=listController
  switching=true
  observer.disconnect()
  pending.clear()
  dirtyDetails.clear()
  clearTimeout(flushTimer)
  clearTimeout(pauseTimer)
  notice()
  let [releases,photo]=name ? (refresh?[]:await cache.getMany(['list:'+name,'avatar:'+name])) : [samples]
  if (signal.aborted) return
  if (!releases) {
    try {
      notice(`Loading @${name}...`)
      const bust = refresh ? {_:Date.now().toString(36)+Math.floor(Math.random()*1e6).toString(36)} : {}
      const first = await api('wishlist',{name,...bust},signal)
      if (signal.aborted) return
      releases = first.items
      let token = first.next
      const seen = new Set()
      while (token) {
        if (seen.has(token)) throw new Error('Bandcamp repeated a page. Try refreshing later.')
        seen.add(token)
        notice(`Loading @${name}: ${releases.length} of ${first.total} releases...`)
        const page = await api('more',{fan:first.fan,token,...bust},signal)
        if (signal.aborted) return
        releases.push(...page.items)
        token = page.next
      }
      releases = [...new Map(releases.map(item=>[item.id,item])).values()]
      photo=first.avatar||0
      cache.put([['avatar:'+name,photo],['list:'+name,releases]])
    } catch (error) {
      if (!signal.aborted) {
        switching=false
        notice(error.message)
        if (items) {
          render()
          if (user && !$('#avatar img')) showAvatar(user,undefined,signal)
        }
      }
      return
    }
  }
  const details=name&&!refresh ? await cache.getMany(releases.map(item=>'detail:'+item.id)) : []
  if (signal.aborted) return
  switching=false
  notice()
  loadingAll=false
  pending.clear()
  measuredReleases.clear()
  // Keep Back and Forward working without putting selections in the address bar.
  if (navigating) history.replaceState({user:name},'')
  else if (!refresh && name!==user) {
    const url=new URL(location.href)
    url.searchParams.delete('user')
    history.pushState({user:name},'',url)
  }
  user=name
  if (user) save('last',user)
  $('#name').value=user
  items=releases.map((item,index)=>{
    const detail=details[index]
    const fresh=detail&&Date.now()-(detail.time||0)<14*86400000
    return {...item,...(fresh?detail:null)}
  })
  byId=new Map(items.map(item=>[item.id,item]))
  const plan=read('plan') || (user ? {queue:[],skipped:[],hide:false,meta:{}} : {queue:['a312948975','t1109542170','t2391810483','a360243932'],skipped:['t438181214','t1020888406'],hide:false,meta:{}})
  applyPlan(plan)
  // Foreign queue entries resolve through byId but miss the bulk detail read,
  // so merge their cached details here rather than refetching every session.
  const listed=new Set(releases.map(item=>item.id))
  const foreignItems=queue.map(id=>byId.get(id)).filter(item=>item&&!listed.has(item.id)&&item.tags==null)
  if (foreignItems.length) {
    const foreignDetails=refresh?[]:await cache.getMany(foreignItems.map(item=>'detail:'+item.id))
    if (signal.aborted) return
    foreignItems.forEach((item,index)=>{
      const detail=foreignDetails[index]
      if (detail&&Date.now()-(detail.time||0)<14*86400000) Object.assign(item,detail)
    })
  }
  const last=read('last')
  $('#source').innerHTML=user
    ? ''
    : `<span class="demo">Demo - sample releases</span>${last?`<button data-action="return">Back to @${esc(last)}</button>`:''}`
  $('#avatar-link').hidden=!user
  $('#refresh').hidden=!user
  $('#permalink').hidden=!user
  if (user) {
    $('#permalink').href=`${location.pathname}?user=${encodeURIComponent(user)}`
    $('#avatar-link').href=`https://bandcamp.com/${encodeURIComponent(user)}/wishlist`
    $('#avatar').textContent=user[0].toUpperCase()
    showAvatar(user,photo,signal)
  }
  document.title=`${user?'@'+user:'Demo'} wishlist - Wishcrate`
  $('#genre').innerHTML=''
  $('#search').value=''
  $('#sort').value='recent'
  render()
  if (items.length) preview(items[0],false)
  else closePlayer()
}

const pending=new Set()
const dirtyDetails=new Set()
let active=0,flushTimer,pauseUntil=0,pauseTimer,rateStreak=0
const observer=new IntersectionObserver(entries=>{
  for (const e of entries) if (e.isIntersecting && e.target.isConnected) requestDetail(byId.get(e.target.dataset.id))
  pump()
},{rootMargin:'600px'})
function requestDetail(item) {
  if (item.url && !item.tags && !item.busy && !item.failed) pending.add(item)
}
function scheduleDetailFlush() {
  if (scrolling) return
  clearTimeout(flushTimer)
  flushTimer=setTimeout(flushDetails,40)
}
function flushDetails() {
  if (!dirtyDetails.size) return
  if (dragging || scrolling) {
    clearTimeout(flushTimer)
    flushTimer=setTimeout(flushDetails,120)
    return
  }
  const updates=[...dirtyDetails]
  dirtyDetails.clear()
  preserveScroll(()=>{
    let queueChanged=false
    for (const item of updates) {
      if (byId.get(item.id)!==item) continue
      if (rowViews.get(item)?.row.isConnected) syncRow(item)
      if (queue.includes(item.id)) queueChanged=true
    }
    if (queueChanged) renderQueue()
  })
  fitColumns()
  if (!active && !pending.size) {
    loadingAll=false
    if (['low','high'].includes($('#sort').value) || $('#search').value || $('#genre').value) return render()
  }
  updateFilters()
}
async function pump() {
  if (switching || !pending.size) return
  const wait=pauseUntil-Date.now()
  if (wait>0) {
    clearTimeout(pauseTimer)
    pauseTimer=setTimeout(pump,wait)
    return
  }
  if (active>=3) return
  const item=pending.values().next().value
  pending.delete(item)
  if (byId.get(item.id)!==item) return pump()
  const {signal}=listController
  item.busy=true
  active++
  pump()
  try {
    const data=await api('details',{url:item.url},signal)
    if (signal.aborted) return
    Object.assign(item,data)
    delete item.failed
    rateStreak=0
    cache.put([['detail:'+item.id,{...data,time:Date.now()}]])
  } catch (error) {
    if (signal.aborted) return
    if (error.status===429 && (item.attempts=(item.attempts||0)+1)<3) {
      rateStreak++
      pauseUntil=Date.now()+Math.min(5000*2**(rateStreak-1),30000)
      pending.add(item)
    } else {
      item.failed=true
    }
  } finally {
    active--
    item.busy=false
    if (!signal.aborted) {
      dirtyDetails.add(item)
      scheduleDetailFlush()
    } else if (!switching && byId.get(item.id)===item) {
      requestDetail(item)
    }
    pump()
  }
}
function updateFilters() {
  const genre=$('#genre'), previous=genre.value
  const tags=[...new Set(items.flatMap(i=>i.tags||[]))].sort((a,b)=>a.localeCompare(b))
  genre.innerHTML='<option value="">All genres</option>'+tags.map(t=>`<option>${esc(t)}</option>`).join('')
  genre.value=previous
  const missing=items.filter(i=>i.url&&!i.tags&&!i.failed).length
  const failed=items.filter(i=>i.url&&i.failed).length
  $('#details').hidden=!missing
  $('#retry-failed').hidden=!failed
  $('#retry-failed').textContent=`Retry loading prices and tags for ${failed} release${failed===1?'':'s'}`
  $('.foot').hidden=!missing&&!failed&&$('tbody').rows.length===items.length
  $('#details').disabled=loadingAll
  $('#details').textContent=`${loadingAll?'Loading':'Load all'} details (${missing} left)`
}
$('#retry-failed').onclick=()=>{
  for (const item of items) if (item.failed) {
    item.failed=false
    item.attempts=0
    requestDetail(item)
  }
  updateFilters()
  pump()
}
$('#details').onclick=()=>{
  loadingAll=true
  items.forEach(requestDetail)
  updateFilters()
  pump()
}
function button(key,label,action=key) {
  const text=esc(label)
  return `<button data-action="${action}" title="${text}" aria-label="${text}">${icon(key)}</button>`
}
function release(i) {
  const art=esc(String(i.art).padStart(10,'0'))
  return `<span class="cover"><img loading="lazy" alt="" src="https://f4.bcbits.com/img/a${art}_7.jpg">
    <button class="preview" data-action="preview" title="Preview release" aria-label="Preview ${esc(i.title)}">${icon('play')}</button></span>
    <div class="meta"><a title="${esc(i.title)}" href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a><span>${esc(i.artist)}</span></div>`
}
let playing
function markPlaying() {
  for (const el of document.querySelectorAll('.now-playing')) el.classList.remove('now-playing')
  if (playing) for (const el of document.querySelectorAll(`[data-id="${playing}"]`)) el.classList.add('now-playing')
}
function preview(item,autoplay=true) {
  playing=item.id
  const type=item.id[0]==='t'?'track':'album'
  const frame=$('#player iframe')
  const style=getComputedStyle(document.documentElement)
  const accent=style.getPropertyValue('--accent').trim().replace('#','')
  const dark=document.documentElement.classList.contains('dark')
  const bgcol=dark?style.getPropertyValue('--surface').trim().replace('#',''):'ffffff'
  frame.src=`https://bandcamp.com/EmbeddedPlayer/${type}=${item.id.slice(1)}/size=small/bgcol=${bgcol}/linkcol=${accent}/transparent=true/autoplay=${autoplay}/`
  $('#player-title').textContent=`${item.title} - ${item.artist}`
  $('#player-title').href=item.url
  $('#player').hidden=false
  document.body.classList.add('playing')
  markPlaying()
  updatePlayerNav()
  updateScrollControls()
  applyFloatBottom()
}
function updatePlayerNav() {
  const ids=[...$('tbody').rows].map(row=>row.dataset.id)
  const index=ids.indexOf(playing)
  $('#player-prev').disabled=index<1
  $('#player-next').disabled=index<0||index>=ids.length-1
}
function stepPlayback(direction) {
  const ids=[...$('tbody').rows].map(row=>row.dataset.id)
  const next=ids[ids.indexOf(playing)+direction]
  if (next) preview(byId.get(next))
}
$('#player-prev').onclick=()=>stepPlayback(-1)
$('#player-next').onclick=()=>stepPlayback(1)
$('#refresh').onclick=()=>load(user,true)
function closePlayer() {
  playing=null
  $('#player').hidden=true
  $('#player iframe').src='about:blank'
  document.body.classList.remove('playing')
  markPlaying()
  updateScrollControls()
  applyFloatBottom()
}
$('#player-close').onclick=closePlayer
const currencySelect=$('#currency')
const formatters=new Map()
let currency=read('currency')??'GBP'
let rates={GBP:1}
function updateCurrencies() {
  const pinned=['GBP','EUR','USD',...['JPY','CAD','AUD','CHF','NZD','SEK','NOK','DKK','PLN'].filter(code=>rates[code])]
  const rest=Object.keys(rates).filter(code=>!pinned.includes(code)).sort()
  const codes=new Set([...pinned,...rest,currency])
  codes.delete('')
  currencySelect.replaceChildren(new Option('Original',''),...[...codes].map(code=>{
    const symbol=currencySymbol(code)
    const shown=symbol===code?currencySymbol(code,true):symbol
    return new Option(shown===code?code:`${code} ${shown}`,code)
  }))
  currencySelect.value=currency
}
async function fetchRates() {
  updateCurrencies()
  const [cached,saved]=await cache.getMany(['rates','ratesTime'])
  if (cached) {
    rates=cached
    updateCurrencies()
    if (items) render()
    if (Date.now()-saved<86400000) return
  }
  // A flaky connection at page load would otherwise strand conversion for
  // the whole session, so retry with widening gaps before admitting defeat.
  for (const delay of [0,2000,8000,30000]) {
    if (delay) await new Promise(resolve=>setTimeout(resolve,delay))
    try {
      const [ratesRes,metaRes]=await Promise.all([
        fetch('https://api.frankfurter.dev/v2/rates?base=GBP',{signal:AbortSignal.timeout(10000)}),
        fetch('https://api.frankfurter.dev/v2/currencies',{signal:AbortSignal.timeout(10000)})
      ])
      if (!ratesRes.ok || !metaRes.ok) throw new Error()
      const quotes=await ratesRes.json()
      const meta=await metaRes.json()
      const fiat=new Set(meta.filter(c=>c.type==='currency'&&c.iso_code!=='XDR').map(c=>c.iso_code))
      const next={GBP:1}
      for (const {quote,rate} of quotes) {
        if (fiat.has(quote) && rate>0) next[quote]=rate
      }
      if (!next.USD || !next.EUR) throw new Error()
      rates=next
      cache.put([['rates',rates],['ratesTime',Date.now()]])
      updateCurrencies()
      if (items) render()
      return
    } catch { /* Try again after the next gap. */ }
  }
  $('#rates-status').hidden=false
  $('#rates-status').textContent=cached?'Using cached exchange rates.':'Exchange rates unavailable. Showing original prices.'
}
currencySelect.onchange=()=>{
  currency=currencySelect.value
  save('currency',currency)
  render()
}
function converted(i) {
  if (!$('#convert').checked) return i
  if (!i.price || !rates[currency] || !rates[i.currency] || currency===i.currency) return i
  return {price:i.price*rates[currency]/rates[i.currency],currency}
}
function baseValue(i) {
  if (i.price==null) return null
  if (!i.price) return 0
  const rate=rates[i.currency]
  return rate?i.price/rate:null
}
function money(value,code) {
  if (!/^[A-Z]{3}$/.test(code)) return esc(`${value} ${code}`)
  if (!formatters.has(code)) formatters.set(code,new Intl.NumberFormat('en-US',{style:'currency',currency:code}))
  return formatters.get(code).format(value)
}
function currencySymbol(code,narrow=false) {
  if (!/^[A-Z]{3}$/.test(code||'')) return '¤'
  const key=narrow?code+':narrow':code
  if (!formatters.has(key)) {
    formatters.set(key,new Intl.NumberFormat('en-US',{style:'currency',currency:code,currencyDisplay:narrow?'narrowSymbol':'symbol'}))
  }
  return formatters.get(key).formatToParts(1).find(p=>p.type==='currency')?.value||'¤'
}
function price(i) {
  if (i.failed) return '<span title="Price and tags failed to load">!</span>'
  if (!i.tags && i.url) return '...'
  if (i.price==null) return '-'
  if (!i.price) return i.plus?'<span title="Name your price">NYP</span>':'Free'
  const shown=converted(i)
  return `<span title="${money(i.price,i.currency)} ${esc(i.currency)}">${money(shown.price,shown.currency)}${i.plus?'+':''}</span>`
}
function tag(t) {
  const palette={ambient:0,electronic:1,house:2,funk:3,psychedelic:4,jazz:5,downtempo:0,techno:3}
  const color=palette[t.toLowerCase()]??t.length%6
  const active=$('#genre').value===t?' active':''
  return `<button class="tag c${color}${active}" data-action="filter" aria-pressed="${!!active}" title="${active?'Clear filter':'Filter by'} ${esc(t)}">${esc(t)}</button>`
}
function tagList(tags=[]) {
  const limit=tagLimit||tags.length
  const hidden=tags.slice(limit)
  const more=hidden.length?`<button class="more" data-action="expand" aria-label="Show ${hidden.length} more tags" title="${esc(hidden.join(', '))}">+${hidden.length}</button>`:''
  return tags.slice(0,limit).map(tag).join('')+more
}
// Keep filtered rows available, but let the whole view go when its list is replaced.
const rowViews=new WeakMap()
let positions=new Map()
function purchaseUnavailable(item) {
  return !!item.tags && item.price==null
}
function syncPlan(view,id) {
  const position=positions.get(id)||0
  if (position!==view.position) {
    const toggle=view.row.querySelector('[data-action=toggle]')
    view.row.classList.toggle('queued',!!position)
    toggle.classList.toggle('ordernum',!!position)
    toggle.title=position?`Position ${position} in Buy next - press to remove`:'Add to Buy next'
    toggle.setAttribute('aria-label',position?`Remove ${byId.get(id).title} from Buy next, position ${position}`:`Add ${byId.get(id).title} to Buy next`)
    toggle.innerHTML=position||icon('plus')
    view.position=position
  }
  const skip=skipped.has(id)
  if (skip!==view.skipped) {
    const control=view.row.querySelector('[data-action=skip]')
    view.row.classList.toggle('skipped',skip)
    control.title=skip?'Unskip release':'Skip release'
    control.setAttribute('aria-label',`${skip?'Unskip':'Skip'} ${byId.get(id).title}`)
    control.innerHTML=icon(skip?'show':'skip')
    view.skipped=skip
  }
}
function syncRow(item,genre=$('#genre').value) {
  let view=rowViews.get(item)
  if (!view) {
    const row=document.createElement('tr')
    row.draggable=true
    row.dataset.id=item.id
    const priceCell='<td class="price"></td>'
    const first=$('#price-first').checked
    row.innerHTML=`<td><div class="release">${icon('grip')}${release(item)}</div></td>
      ${first?priceCell:''}<td><div class="tags"></div></td>${first?'':priceCell}
      <td><div class="actions"><button data-action="toggle"></button>
      ${item.url?`<a class="buy" href="${esc(item.url)}" target="_blank" rel="noopener" title="Buy on Bandcamp" aria-label="Buy ${esc(item.title)} on Bandcamp"></a>`:'<span class="buy unavailable" aria-hidden="true">-</span>'}
      <button data-action="skip"></button></div></td>`
    view={row,buy:row.querySelector('a.buy'),priceCell:row.querySelector('td.price')}
    rowViews.set(item,view)
  }
  syncPlan(view,item.id)
  view.row.classList.toggle('now-playing',playing===item.id)
  if (view.tags!==item.tags || view.genre!==genre || view.limit!==tagLimit) {
    view.row.querySelector('.tags').innerHTML=tagList(item.tags)
    Object.assign(view,{tags:item.tags,genre,limit:tagLimit})
  }
  const shown=price(item)
  if (shown!==view.price) {
    view.priceCell.innerHTML=shown
    if (view.buy) {
      const unavailable=purchaseUnavailable(item)
      view.buy.textContent=currencySymbol(item.currency)
      view.buy.classList.toggle('unavailable',unavailable)
      view.buy.title=unavailable?'Digital purchase unavailable - open on Bandcamp':'Buy on Bandcamp'
      view.buy.setAttribute('aria-label',`${unavailable?'Open':'Buy'} ${item.title} on Bandcamp${unavailable?', digital purchase unavailable':''}`)
    }
    view.price=shown
  }
  return view.row
}
function syncTable(items,genre) {
  const body=$('tbody')
  const rows=items.map(item=>syncRow(item,genre))
  const visible=new Set(rows)
  for (const row of [...body.rows]) if (!visible.has(row)) row.remove()
  let cursor=body.firstElementChild
  for (const row of rows) {
    if (row===cursor) cursor=cursor.nextElementSibling
    else body.insertBefore(row,cursor)
  }
}
let fitting
const measuredReleases=new Map()
function fitColumns() {
  if (fitting) return
  fitting=true
  requestAnimationFrame(()=>{
    fitting=false
    preserveScroll(()=>{
      fitTableColumns()
      balanceTagLines()
    })
  })
}
function measureReleases(rows) {
  const missing=[]
  for (const row of rows) if (!measuredReleases.has(row.dataset.id)) missing.push(row.querySelector('.release'))
  for (const release of missing) {
    release.style.width='max-content'
    release.querySelector('.meta').style.width='max-content'
  }
  for (const release of missing) {
    measuredReleases.set(release.closest('tr').dataset.id,{
      width:release.offsetWidth,
      text:release.querySelector('.meta').offsetWidth
    })
  }
  for (const release of missing) {
    release.style.width=''
    release.querySelector('.meta').style.width=''
  }
  return rows.map(row=>measuredReleases.get(row.dataset.id))
}
const measuredPrices=new Map()
let priceProbe
function measurePrice(text) {
  if (!measuredPrices.has(text)) {
    if (!priceProbe) {
      priceProbe=document.createElement('span')
      priceProbe.className='price'
      priceProbe.style.cssText='position:absolute;visibility:hidden;white-space:nowrap'
      document.body.appendChild(priceProbe)
    }
    priceProbe.textContent=text
    measuredPrices.set(text,priceProbe.offsetWidth)
  }
  return measuredPrices.get(text)
}
function measureTagWidths(rows) {
  const chipStyles=new Map()
  const chipStyle=chip=>{
    const kind=chip.classList.contains('more')?'more':'tag'
    if (!chipStyles.has(kind)) chipStyles.set(kind,getComputedStyle(chip))
    return chipStyles.get(kind)
  }
  const firstTags=rows.map(row=>row.querySelector('.tags')).find(tags=>tags?.children.length)
  if (!firstTags) return rows.map(()=>0)
  const style=getComputedStyle(firstTags)
  const padding=parseFloat(style.paddingRight)||0
  const zoom=parseFloat(getComputedStyle(document.documentElement).zoom)||1
  return rows.map(row=>{
    const chips=[...row.querySelector('.tags').querySelectorAll('.tag,.more')]
    if (!chips.length) return 0
    const spacing=parseFloat(chipStyle(chips[0]).marginRight)||0
    const width=chips.reduce((width,chip)=>width+chip.getBoundingClientRect().width/zoom,padding+spacing*(chips.length-1))
    return Math.ceil(width)
  })
}
// Browsers wrap atomic inline boxes greedily, so work out the evenest split
// here and force it with breaks.
function balanceTagLines() {
  const rows=[...$('tbody').rows]
  if (!rows.length) return
  const chipStyles=new Map()
  const chipStyle=chip=>{
    const kind=chip.classList.contains('more')?'more':'tag'
    if (!chipStyles.has(kind)) chipStyles.set(kind,getComputedStyle(chip))
    return chipStyles.get(kind)
  }
  const firstBox=rows.map(row=>row.querySelector('.tags')).find(box=>box?.querySelector('.tag,.more'))
  if (!firstBox) return
  const boxStyle=getComputedStyle(firstBox)
  const inset=(parseFloat(boxStyle.paddingLeft)||0)+(parseFloat(boxStyle.paddingRight)||0)
  const margin=parseFloat(chipStyle(firstBox.querySelector('.tag,.more')).marginRight)||0
  // Measurements do not depend on any current breaks, so measure every row
  // first and only rewrite the rows whose split actually changes.
  const updates=[]
  for (const row of rows) {
    const box=row.querySelector('.tags')
    if (!box) continue
    const chips=[...box.querySelectorAll('.tag,.more')]
    const current=[]
    let seen=-1
    for (const node of box.childNodes) {
      if (node.nodeType===1&&node.matches('.tag,.more')) seen++
      else if (node.nodeName==='BR'&&node.classList.contains('tag-break')) current.push(seen+1)
    }
    const desired=[]
    if (chips.length>=2) {
      // Measure fractionally: integer chip widths can undershoot the true row
      // width enough to leave a marginally overflowing row greedily wrapped.
      const zoom=parseFloat(getComputedStyle(document.documentElement).zoom)||1
      const widths=chips.map(chip=>chip.getBoundingClientRect().width/zoom)
      // Line widths include inter-chip margins but not the trailing one.
      const lineWidth=(from,to)=>{
        let width=0
        for (let index=from;index<to;index++) width+=widths[index]+(index>from?margin:0)
        return width
      }
      const available=box.getBoundingClientRect().width/zoom-inset-0.5
      if (available>=40&&lineWidth(0,widths.length)>available) {
        const linesFor=width=>{
          let lines=1,used=0
          for (const chipWidth of widths) {
            const need=used?used+margin+chipWidth:chipWidth
            if (used&&need>width) { lines++;used=chipWidth }
            else used=need
          }
          return lines
        }
        const lines=linesFor(available)
        if (lines>=2) {
          // The narrowest width still wrapping to this few lines gives the evenest split.
          let low=0,high=available
          for (let step=0;step<24;step++) {
            const mid=(low+high)/2
            if (linesFor(mid)<=lines) high=mid
            else low=mid
          }
          let used=0
          widths.forEach((chipWidth,index)=>{
            const need=used?used+margin+chipWidth:chipWidth
            if (used&&need>high) { desired.push(index);used=chipWidth }
            else used=need
          })
        }
      }
    }
    if (desired.join()!==current.join()) updates.push({box,chips,desired})
  }
  for (const {box,chips,desired} of updates) {
    for (const br of box.querySelectorAll('br.tag-break')) br.remove()
    for (const index of desired) {
      const br=document.createElement('br')
      br.className='tag-break'
      chips[index].before(br)
    }
  }
}
function wrapCost(widths,available) {
  let cost=0,count=0
  available=Math.max(1,available)
  for (const natural of widths) {
    if (!natural) continue
    count++
    if (natural>available) cost+=Math.ceil(natural/available)-1
  }
  return count?cost/count:0
}
function balancedReleaseWidth(releaseWidths,releaseTextWidths,tagWidths,flexible,defaultWidth,releaseOverhead) {
  const preferReleases=$('#wide').checked,preferTags=$('#nowrap').checked
  if (!preferReleases&&!preferTags) return defaultWidth
  let minimum=Math.min(defaultWidth,Math.max(190,Math.round(flexible*.22)))
  let maximum=Math.max(minimum,Math.min(
    releaseWidths.at(-1)+2,
    Math.round(flexible*.62),
    flexible-140
  ))
  // A single preference never spends the space it creates on the other column.
  if (preferTags&&!preferReleases) maximum=Math.min(maximum,defaultWidth)
  if (preferReleases&&!preferTags) minimum=Math.min(maximum,defaultWidth)
  const candidates=new Set([minimum,maximum,Math.min(defaultWidth,maximum)])
  const clamp=width=>Math.max(minimum,Math.min(maximum,Math.ceil(width)))
  for (const width of releaseWidths) candidates.add(clamp(width+2))
  for (const width of tagWidths) if (width) candidates.add(clamp(flexible-width))
  const releaseWeight=preferReleases?(preferTags?1:3):1
  const tagWeight=preferTags?(preferReleases?1:3):1
  let best=Math.min(defaultWidth,maximum),bestCost=Infinity,bestShift=Infinity
  for (const candidate of candidates) {
    const cost=releaseWeight*wrapCost(releaseTextWidths,candidate-releaseOverhead)+tagWeight*wrapCost(tagWidths,flexible-candidate)
    const shift=Math.abs(candidate-defaultWidth)
    if (cost<bestCost-.0001 || (Math.abs(cost-bestCost)<=.0001 && shift<bestShift)) {
      best=candidate
      bestCost=cost
      bestShift=shift
    }
  }
  return best
}
// The width preferences unlock the expanded layout as a ceiling, then clamp
// it back down to what the measured content actually needs: nothing wraps at
// the natural widths, and shorter content keeps the default layout width.
function fitLayoutWidth(wraps,releaseWidths,tagWidths,defaultWidth) {
  const preferReleases=$('#wide').checked,preferTags=$('#nowrap').checked
  if (!preferReleases&&!preferTags) {
    for (const wrap of wraps) wrap.style.width=''
    return
  }
  const table=$('table')
  const head=table.tHead.rows[0].cells
  const html=document.documentElement
  for (const wrap of wraps) wrap.style.width=''
  const expanded=wraps.map(wrap=>wrap.offsetWidth)
  const expandedTable=table.offsetWidth
  html.classList.remove('wide','nowrap')
  const fallback=wraps.map(wrap=>wrap.offsetWidth)
  const defaultTable=table.offsetWidth
  html.classList.toggle('wide',preferReleases)
  html.classList.toggle('nowrap',preferTags)
  if (!expandedTable||expandedTable<=defaultTable) return
  const fixed=table.tHead.querySelector('th.price').offsetWidth+head[head.length-1].offsetWidth
  const tagsShare=Math.max(0,defaultTable-fixed-defaultWidth)
  const extraRelease=preferReleases?Math.max(0,Math.min(releaseWidths.at(-1)+2,500)-defaultWidth):0
  const extraTags=preferTags?Math.max(0,Math.max(...tagWidths)+4-tagsShare):0
  const needed=defaultTable+extraRelease+extraTags
  const surplus=Math.round(expandedTable-Math.min(needed,expandedTable))
  if (surplus<=1) return
  const span=expandedTable-defaultTable
  wraps.forEach((wrap,index)=>{
    const share=(expanded[index]-fallback[index])/span
    wrap.style.width=Math.max(fallback[index],Math.round(expanded[index]-surplus*share))+'px'
  })
}
function fitTableColumns() {
  const table=$('table')
  const head=table.tHead.rows[0].cells
  const priceHead=table.tHead.querySelector('th.price')
  const wraps=[...document.querySelectorAll('.wrap')]
  if (document.body.clientWidth<701) {
    table.style.width=''
    head[0].style.width=''
    priceHead.style.width=''
    for (const wrap of wraps) wrap.style.width=''
    return
  }
  const rows=[...table.tBodies[0].rows]
  if (!rows.length) return
  const releaseMeasurements=measureReleases(rows)
  const releaseWidths=releaseMeasurements.map(measurement=>measurement.width)
  const releaseTextWidths=releaseMeasurements.map(measurement=>measurement.text)
  const releaseOverhead=releaseMeasurements.reduce((overhead,measurement)=>Math.max(overhead,measurement.width-measurement.text),0)
  let widestPrice=0
  for (const row of rows) {
    const priceText=row.querySelector('td.price')?.textContent.trim()
    if (priceText) widestPrice=Math.max(widestPrice,measurePrice(priceText))
  }
  // Leave room for the cell padding and rounding at fractional interface sizes.
  priceHead.style.width=Math.min(Math.max(44,widestPrice+4),110)+'px'
  const tagWidths=measureTagWidths(rows)
  releaseWidths.sort((a,b)=>a-b)
  const typicalRelease=releaseWidths[Math.ceil(releaseWidths.length*.85)-1]
  // Normally let outlier titles wrap. The width preferences measure both
  // columns and share the flexible space to minimise estimated wrapped lines.
  let width=table.parentElement.clientWidth
  fitLayoutWidth(wraps,releaseWidths,tagWidths,Math.min(typicalRelease+2,500,Math.round(width*0.45)))
  width=table.parentElement.clientWidth
  const defaultWidth=Math.min(typicalRelease+2,500,Math.round(width*0.45))
  const flexible=width-priceHead.offsetWidth-head[3].offsetWidth
  const releaseWidth=balancedReleaseWidth(releaseWidths,releaseTextWidths,tagWidths,flexible,defaultWidth,releaseOverhead)
  head[0].style.width=releaseWidth+'px'
  table.style.width=''
}
window.addEventListener('resize',fitColumns)
document.fonts?.ready.then(()=>{
  if (!$('tbody').rows.length) return
  measuredReleases.clear()
  measuredPrices.clear()
  fitColumns()
})
function render() {
  if (!items) return
  observer.disconnect()
  // Keep scheduled retries across filters, but drop off-screen prefetches.
  if (!loadingAll) for (const item of pending) if (!item.attempts) pending.delete(item)
  dirtyDetails.clear()
  clearTimeout(flushTimer)
  if (!active && !pending.size) loadingAll=false
  const query=$('#search').value.trim().toLowerCase(), genre=$('#genre').value, sort=$('#sort').value
  const rows=items.filter(i=>
    (!$('#hide').checked||!skipped.has(i.id)) && (!genre||i.tags?.includes(genre)) &&
    [i.title,i.artist,...(i.tags||[])].some(s=>s.toLowerCase().includes(query)))
  if (sort==='old') rows.reverse()
  if (['title','artist'].includes(sort)) rows.sort((a,b)=>a[sort].localeCompare(b[sort]))
  if (['low','high'].includes(sort)) rows.sort((a,b)=>{
    const av=baseValue(a),bv=baseValue(b)
    return (av==null)-(bv==null) || ((av||0)-(bv||0))*(sort==='low'?1:-1)
  })
  $('#count').textContent=items.length
  $('#results').textContent=`Showing ${rows.length} of ${items.length} releases`
  positions=new Map(queue.map((id,index)=>[id,index+1]))
  syncTable(rows,genre)
  $('#empty').hidden=!!rows.length
  updateFilters()
  updatePlayerNav()
  $('#empty').textContent=items.length?'No matching releases. Try changing the filters.':'This wishlist is empty.'
  for (const row of $('tbody').rows) if (!byId.get(row.dataset.id).tags) observer.observe(row)
  renderQueue()
  fitColumns()
  if (loadingAll) items.forEach(requestDetail)
  pump()
}
function renderQueue() {
  const focus=document.activeElement
  const entry=focus.closest('#list .entry')
  const oldIndex=entry && [...$('#list').children].indexOf(entry)
  $('#jumpCount').textContent=$('#queued').textContent=queue.length
  const totals=new Map()
  let unknown=0
  $('#list').innerHTML=queuedItems().map((i,n)=>{
    requestDetail(i)
    if (i.price==null) unknown++
    else if (i.price) {
      const shown=converted(i)
      totals.set(shown.currency,(totals.get(shown.currency)||0)+shown.price)
    }
    return `<div class="entry${playing===i.id?' now-playing':''}" role="listitem" aria-label="${n+1}. ${esc(i.title)} by ${esc(i.artist)}" tabindex="0" draggable="true" data-id="${esc(i.id)}">
      ${icon('grip')}<b>${n+1}</b>${release(i)}<span class="price">${price(i)}</span>
      <div class="moves">${n?button('up',`Move ${i.title} up`):''}${n<queue.length-1?button('down',`Move ${i.title} down`):''}</div>
      ${button('x',`Remove ${i.title} from Buy next`,'toggle')}</div>`
  }).join('')
  if (entry) {
    const target=$(`#list [data-id="${entry.dataset.id}"]`)||$('#list').children[Math.min(oldIndex,queue.length-1)]
    const selector=focus.dataset.action?`[data-action="${focus.dataset.action}"]`:'a'
    const control=focus!==entry && target?.querySelector(selector)
    ;(control||target||$('#fold')).focus({preventScroll:true})
  }
  $('#total').innerHTML=[...totals].map(([c,v])=>money(v,c)).join('<br>') || (unknown?'Pending':money(0,currency))
  $('#unknown').textContent=unknown?`${unknown} not yet priced`:''
}
function saveQueue() {
  persist()
  const previous=positions
  positions=new Map(queue.map((id,index)=>[id,index+1]))
  for (const id of new Set([...previous.keys(),...queue])) {
    if (previous.get(id)===positions.get(id)) continue
    const view=rowViews.get(byId.get(id))
    if (view) syncPlan(view,id)
  }
  renderQueue()
  pump()
}
function move(id,index) {
  queue=queue.filter(q=>q!==id)
  queue.splice(index,0,id)
  saveQueue()
  $('#plan-status').textContent=`${byId.get(id).title} is number ${queue.indexOf(id)+1} of ${queue.length} in Buy next.`
}
function step(id,delta) {
  const index=queue.indexOf(id)+delta
  if (index<0||index>=queue.length) return
  move(id,index)
  $(`#list [data-id="${id}"]`).focus()
}
document.addEventListener('click',e=>{
  const control=e.target.closest('[data-action]')
  if (!control) return
  const id=control.closest('[data-id]')?.dataset.id
  switch(control.dataset.action) {
    case 'return': return load(read('last'))
    case 'expand': {
      const tags=control.parentElement
      tags.innerHTML=byId.get(id).tags.map(tag).join('')
      tags.children[tagLimit]?.focus()
      fitColumns()
      return
    }
    case 'preview': preview(byId.get(id)); return
    case 'filter': {
      const row=control.closest('tr')
      $('#genre').value=$('#genre').value===control.textContent?'':control.textContent
      render()
      const active=[...row.querySelectorAll('.tag')].find(tag=>tag.textContent===control.textContent)
      ;(active||$('#genre')).focus()
      return
    }
    case 'skip': {
      const index=control.closest('tr').sectionRowIndex
      skipped.has(id)?skipped.delete(id):skipped.add(id)
      persist()
      $('#plan-status').textContent=`${byId.get(id).title} ${skipped.has(id)?'skipped':'unskipped'}.`
      if ($('#hide').checked) {
        render()
        const rows=$('tbody').rows
        const next=rows[Math.min(index,rows.length-1)]
        ;(next?.querySelector('[data-action=skip]')||$('#search')).focus()
        return
      }
      return syncPlan(rowViews.get(byId.get(id)),id)
    }
    case 'toggle':
      queue.includes(id)?queue.splice(queue.indexOf(id),1):queue.push(id)
      $('#plan-status').textContent=`${byId.get(id).title} ${queue.includes(id)?'added to':'removed from'} Buy next.`
      return saveQueue()
    case 'up': return step(id,-1)
    case 'down': return step(id,1)
  }
})
$('tbody').onkeydown=e=>{
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !['ArrowUp','ArrowDown'].includes(e.key)) return
  const row=e.target.closest('tr')
  const next=e.key==='ArrowUp'?row.previousElementSibling:row.nextElementSibling
  if (!next) return
  const action=e.target.dataset.action
  const selector=action?`[data-action="${action}"]`:e.target.matches('.buy')?'.buy':'.meta a'
  e.preventDefault()
  ;(next.querySelector(selector)||next.querySelector('.meta a')).focus()
}
$('#list').onkeydown=e=>{
  if (['ArrowUp','ArrowDown'].includes(e.key)) {
    e.preventDefault()
    step(e.target.closest('.entry').dataset.id,e.key==='ArrowUp'?-1:1)
  }
}
document.ondragstart=e=>{
  const source=e.target.closest('[data-id]')
  dragging=source?.dataset.id
  if (!dragging) return
  source.classList.add('dragging')
  e.dataTransfer.setData('text/plain',dragging)
  $('#queue').classList.add('drag')
}
function clearMark() {
  $('.before')?.classList.remove('before')
}
$('#queue').ondragover=e=>{
  if (!dragging) return
  e.preventDefault()
  clearMark()
  if (appearance.folded) return
  const next=[...$('#list').children].find(el=>{
    const rect=el.getBoundingClientRect()
    return el.dataset.id!==dragging && rect.top+rect.height/2>e.clientY
  })
  ;(next||$('.drop')).classList.add('before')
}
function endDrag() {
  clearMark()
  dragging=null
  $('.dragging')?.classList.remove('dragging')
  $('#queue').classList.remove('drag')
}
document.ondragend=endDrag
$('#queue').ondrop=e=>{
  e.preventDefault()
  if (!dragging) return
  const id=dragging
  const index=queue.filter(q=>q!==id).indexOf($('.before')?.dataset.id)
  endDrag()
  move(id,index<0?queue.length:index)
}
$('#search').oninput=render
$('#genre').onchange=$('#sort').onchange=render
$('#hide').onchange=()=>{
  if (!items) return
  persist()
  render()
}
$('.brand').onclick=e=>{
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  load('')
}
$('form').onsubmit=e=>{
  e.preventDefault()
  const name=$('#name').value.trim().toLowerCase()
  if (name) load(name)
}
if (!read('help-seen')) $('#help').classList.add('pulse')
$('#help').onclick=()=>{
  $('#help').classList.remove('pulse')
  save('help-seen',true)
  $('dialog').showModal()
}
if (!read('view-seen')) $('#view').classList.add('pulse')
$('#view').addEventListener('click',()=>{
  $('#view').classList.remove('pulse')
  save('view-seen',true)
})
$('#close').onclick=()=>$('dialog').close()
$('#demo').onclick=()=>{$('dialog').close();load('')}
fetchRates()
addEventListener('popstate',()=>load(currentWishlist(),false,true))
;(async()=>{
  // A migration failure must never cost the app its startup: the legacy
  // keys survive a throw, so the migration simply retries on the next load.
  try { await migratePlans() } catch {}
  load(currentWishlist(),false,true)
})()
