// Only replaceable data belongs here. Plans and preferences use localStorage.
const cache=(()=>{
  function write(db,entries) {
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('cache','readwrite')
      tx.oncomplete=resolve
      tx.onabort=()=>reject(tx.error)
      const store=tx.objectStore('cache')
      for (const [key,value] of entries) store.put(value,key)
    })
  }

  async function migrate(db) {
    const legacy=[]
    for (const key of Object.keys(localStorage)) {
      if (!/^wishcrate:(?:list:|avatar:|detail:|rates$|ratesTime$)/.test(key)) continue
      const raw=localStorage.getItem(key)
      try { legacy.push([key,raw,JSON.parse(raw)]) } catch { continue }
    }
    if (!legacy.length) return
    await write(db,legacy.map(([key,,value])=>[key.slice('wishcrate:'.length),value]))
    // Another tab may have changed a value while the transaction committed.
    for (const [key,raw] of legacy) {
      if (localStorage.getItem(key)===raw) localStorage.removeItem(key)
    }
  }

  let legacyAvailable=true
  const ready=new Promise((resolve,reject)=>{
    const request=indexedDB.open('wishcrate-cache',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('cache')
    request.onerror=request.onblocked=reject
    request.onsuccess=()=>resolve(request.result)
  }).then(async db=>{
    try {
      await migrate(db)
      legacyAvailable=false
    } catch { /* Keep the legacy cache if migration fails. */ }
    return db
  }).catch(()=>null)

  async function getMany(keys) {
    const db=await ready
    if (!keys.length) return []
    if (db) {
      try {
        // One transaction per wishlist, not one per release.
        const values=await new Promise((resolve,reject)=>{
          const tx=db.transaction('cache')
          const store=tx.objectStore('cache')
          const requests=keys.map(key=>store.get(key))
          tx.oncomplete=()=>resolve(requests.map(r=>r.result))
          tx.onabort=()=>reject(tx.error)
        })
        return legacyAvailable?values.map((value,i)=>value??read(keys[i])):values
      } catch { /* A cache miss is recoverable. */ }
    }
    return keys.map(read)
  }

  async function put(entries) {
    const db=await ready
    if (!db) return
    try { await write(db,entries) } catch { /* Never spill cache writes into plan storage. */ }
  }
  return {getMany,put}
})()

// Import only plan data and recognised settings, never arbitrary storage keys.
function validateBackup(data) {
  function require(valid) {
    if (!valid) throw new Error('Invalid or unsupported Wishcrate backup.')
  }
  require(data?.format==='wishcrate' && data.version===1 && Array.isArray(data.plans))
  const users=new Set()
  for (const plan of data.plans) {
    require(typeof plan?.user==='string' && /^[a-z0-9_-]{0,80}$/.test(plan.user))
    require(!users.has(plan.user) && typeof plan.hide==='boolean')
    users.add(plan.user)
    for (const ids of [plan.queue,plan.skipped]) {
      require(Array.isArray(ids) && new Set(ids).size===ids.length)
      require(ids.every(id=>typeof id==='string' && /^[at]\d+$/.test(id)))
    }
  }
  require(typeof data.currency==='string' && (!data.currency || /^[A-Z]{3}$/.test(data.currency)))
  require(data.appearance && typeof data.appearance==='object' && !Array.isArray(data.appearance))
  const options=[...document.querySelectorAll('#appearance input[type=radio]')]
  const switches=[...document.querySelectorAll('#appearance input[type=checkbox]:not(#hide)')]
  for (const [key,value] of Object.entries(data.appearance)) {
    if (key==='folded' || switches.some(input=>input.id===key)) require(typeof value==='boolean')
    else if (key==='floatBottom') require(Number.isFinite(value) && value>=0)
    else if (key==='uiSize' && value===0.85) continue
    else {
      const numeric=key==='tagsShown'||key==='uiSize'
      require(typeof value===(numeric?'number':'string'))
      require(options.some(input=>input.name===key && input.value===String(value)))
    }
  }
  return data
}

function restoreBackup(data,settings) {
  const entries=data.plans.map(({user,queue,skipped,hide})=>['plan:'+user,{queue,skipped,hide}])
  if (settings) entries.push(['appearance',data.appearance],['currency',data.currency])
  const written=[]
  try {
    for (const [key,value] of entries) {
      const name='wishcrate:'+key
      const previous=localStorage.getItem(name)
      localStorage.setItem(name,JSON.stringify(value))
      written.push([name,previous])
    }
  } catch {
    // localStorage has no transactions. Undo completed writes in reverse order.
    for (const [name,previous] of written.reverse()) {
      if (previous===null) localStorage.removeItem(name)
      else localStorage.setItem(name,previous)
    }
    throw new Error('Could not save this backup. Check browser storage and try again.')
  }
}
