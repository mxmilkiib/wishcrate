import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'

// Embed the ID in the page itself so an old tab never reports a newer build.
const root=new URL('../',import.meta.url)
const page=new URL('public/index.html',root)
const html=readFileSync(page,'utf8')
const marker='<small id="build">Local development</small>'
if (!html.includes(marker)) throw new Error('Missing local build marker in index.html')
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
for (const path of ['public/app.js','public/storage.js','public/style.css','server.py','requirements.txt','vercel.json']) {
  hash.update('\0').update(input(path))
}
const label='Build '+hash.digest('hex').slice(0,10)
console.log(label)
if (process.argv.includes('--write')) {
  writeFileSync(page,html.replace(marker,`<small id="build">${label}</small>`))
}
