import {createHash} from 'node:crypto'
import {cpSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs'

// Embed the ID in the page itself so an old tab never reports a newer build.
const root=new URL('../',import.meta.url)
const write=process.argv.includes('--write')
const stage=process.argv.includes('--stage')
const publish=process.argv.includes('--publish')
if ([write,stage,publish].filter(Boolean).length>1) throw new Error('Select one build mode')
if (publish && process.env.VERCEL!=='1') throw new Error('Use --write for a local build')
const output=new URL(stage||publish?'public/':'dist/',root)
let html=readFileSync(new URL('public/index.html',root),'utf8')
const marker='<small id="build">Local development</small>'
if (!html.includes(marker)) throw new Error('Missing local build marker in index.html')
// Assets are content-addressed and wholly generated, so stale hashes from
// earlier builds are safe - and worth removing - rather than shipped forever.
if (write||stage) {
  rmSync(new URL('assets/',output),{recursive:true,force:true})
  mkdirSync(new URL('assets/',output),{recursive:true})
}
for (const file of ['app.js','storage.js','style.css','crate.svg']) {
  const bytes=input('public/'+file)
  const digest=createHash('sha256').update(bytes).digest('hex').slice(0,16)
  const path='assets/'+file.replace('.',`.${digest}.`)
  if (!html.includes(`"/${file}`)) throw new Error(`Missing ${file} in index.html`)
  html=html.replaceAll(`"/${file}`,`"/${path}`)
  // The Python preset collects static paths before running the build command.
  const asset=new URL(path,output)
  if (write||stage) writeFileSync(asset,bytes)
  if (publish && !readFileSync(asset).equals(bytes)) throw new Error(`Stale ${path}`)
}
const hash=createHash('sha256').update(html)
function input(path) {
  const data=readFileSync(new URL(path,root))
  if (path!=='vercel.json') return data
  // Vercel injects project metadata and minifies vercel.json before the build.
  const config=JSON.parse(data.toString())
  delete config.name
  delete config.version
  return JSON.stringify(config)
}
for (const path of ['server.py','requirements.txt','vercel.json']) {
  hash.update('\0').update(input(path))
}
const label='Build '+hash.digest('hex').slice(0,10)
console.log(label)
if (write) {
  for (const file of ['fonts','favicon.svg','og-image.png']) {
    cpSync(new URL('public/'+file,root),new URL(file,output),{recursive:true})
  }
}
if (write||publish) writeFileSync(new URL('index.html',output),html.replace(marker,`<small id="build">${label}</small>`))
