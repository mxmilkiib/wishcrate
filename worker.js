const base='https://bandcamp.com'
const releaseURL=/^https:\/\/[a-z0-9-]+\.bandcamp\.com\/(album|track)\/[\w-]+$/

function fail(status,error) {
  throw Response.json({error},{status})
}

async function bandcamp(url,options={}) {
  const response=await fetch(url,{...options,signal:AbortSignal.timeout(20000)})
  if (response.status===404) fail(404,'No public Bandcamp page found. Check the username.')
  if (response.status===429) fail(429,'Bandcamp rate limit reached. Try again later.')
  if (!response.ok) fail(502,'Bandcamp could not serve this request. Try again later.')
  return response
}

// HTMLRewriter exposes encoded text and attributes. Decode one layer only.
const entities={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '}
function decode(text) {
  return text.replace(/&(amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-fA-F]+);/g,(_,key)=>
    entities[key]??String.fromCodePoint(Number(key.slice(1).replace('x','0x'))))
}

async function parse(url,rewriter) {
  const response=await bandcamp(url)
  let title=''
  rewriter.on('title',{text(chunk) { title+=chunk.text }})
  await rewriter.transform(response).body.pipeTo(new WritableStream())
  if (/client challenge/i.test(title)) {
    fail(502,'Bandcamp requires browser verification and cannot serve this page to the Worker.')
  }
}

function release(item) {
  const {subdomain,slug}=item.url_hints||{}
  const url=subdomain&&slug?`https://${subdomain}.bandcamp.com/${item.item_type}/${slug}`:item.item_url
  return {
    id:item.item_type[0]+item.item_id, title:item.item_title, artist:item.band_name,
    art:item.item_art_id, url:releaseURL.test(url)?url:'', buy:item.is_purchasable??true
  }
}

async function wishlist(name) {
  if (!/^[a-z0-9_-]{1,80}$/.test(name)) fail(400,'Enter a Bandcamp username, not a URL.')
  let blob
  await parse(`${base}/${name}/wishlist`,new HTMLRewriter().on('#pagedata[data-blob]',{
    element(el) { blob=el.getAttribute('data-blob') }
  }))
  if (!blob) fail(404,'No public fan profile found. Check the username.')
  const profile=JSON.parse(decode(blob))
  const wish=profile.wishlist_data
  if (!wish) fail(404,'No public wishlist found.')
  if (wish.hidden) fail(400,'This wishlist is private.')
  const items=wish.sequence.map(key=>release(profile.item_cache.wishlist[key]))
  return {items,fan:profile.fan_data.fan_id,avatar:profile.fan_data.photo?.image_id??null,total:wish.item_count,
    next:items.length<wish.item_count?wish.last_token:null}
}

async function more(fan,token) {
  if (!/^\d+$/.test(fan) || !token || token.length>256) fail(400,'Invalid wishlist page.')
  const response=await bandcamp(`${base}/api/fancollection/1/wishlist_items`,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({fan_id:Number(fan),older_than_token:token,count:100})
  })
  const data=await response.json()
  return {items:data.items.map(release),next:data.more_available?data.last_token:null}
}

async function details(url) {
  if (!releaseURL.test(url)) fail(400,'Invalid Bandcamp release.')
  const tags=new Set()
  const button='.buyItem.digital .main-button'
  let tag='',label='',amount='',currency='',seller='',plus=false
  await parse(url,new HTMLRewriter()
    .on('.tralbum-tags .tag',{
      element(el) {
        tag=''
        el.onEndTag(()=>tags.add(decode(tag.trim())))
      },
      text(chunk) { tag+=chunk.text }
    })
    .on(button,{text(chunk) { label+=chunk.text }})
    .on(`${button} .base-text-color`,{text(chunk) { amount+=chunk.text }})
    .on(`${button} .buyItemExtra:not(.buyItemNyp)`,{text(chunk) { currency+=chunk.text }})
    .on(`${button} .buyItemNyp`,{element() { plus=true }})
    .on('div[data-blob]',{element(el) {
      const blob=el.getAttribute('data-blob')||''
      if (seller || !blob.includes('item_sellers')) return
      try {
        const sellers=JSON.parse(decode(blob)).item_sellers||{}
        seller=Object.values(sellers).find(s=>s.currency)?.currency||''
      } catch {}
    }}))
  if (!currency) currency=seller
  const value=decode(amount).replace(/[^\d.]/g,'')
  currency=currency.trim()
  let price=value&&currency?Number(value):null
  if (/name your price|free download/i.test(label)) {
    price=0
    plus=/name your price/i.test(label)
  }
  return {tags:[...tags],price,currency,plus}
}

export default {
  async fetch(request) {
    const {pathname,searchParams}=new URL(request.url)
    const get=key=>searchParams.get(key)||''
    try {
      if (request.method!=='GET') fail(405,'Only GET requests are supported.')
      let data
      switch (pathname) {
        case '/api/wishlist': data=await wishlist(get('name')); break
        case '/api/more': data=await more(get('fan'),get('token')); break
        case '/api/details': data=await details(get('url')); break
        default: fail(404,'Not found.')
      }
      return Response.json(data,{headers:{'Cache-Control':'no-store'}})
    } catch (error) {
      if (error instanceof Response) return error
      console.error(error.message)
      return Response.json({error:'Could not read Bandcamp data. Try again later.'},{status:502})
    }
  }
}
