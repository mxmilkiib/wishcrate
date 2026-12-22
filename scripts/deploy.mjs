#!/usr/bin/env node
// Deployment pipeline. Runs the browser suites, stamps and uploads the
// build, byte-verifies the candidate against the local dist, promotes it,
// waits for propagation and runs the production harness. Exits non-zero at
// the first failing step. The deployment log entry in PROJECT_STATUS.md and
// the record commit remain manual: they need the narrative this lacks.
// Usage: node scripts/deploy.mjs

import {execFileSync,execFile} from 'node:child_process'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {promisify} from 'node:util'

const runFile=promisify(execFile)
const root=new URL('..',import.meta.url).pathname
const ORIGIN='https://bandcamp-wishlist-list.vercel.app'
const scratch=mkdtempSync(join(tmpdir(),'wishcrate-deploy-'))
process.on('exit',()=>{ try { rmSync(scratch,{recursive:true,force:true}) } catch {} })

function step(name) {
  console.log(`\n== ${name}`)
}
function fail(stepName,error) {
  console.error(`\n${stepName} failed: ${error.message||error}`)
  process.exit(1)
}
async function run(command,args,stepName,options={}) {
  try {
    return await runFile(command,args,{cwd:root,maxBuffer:64*1024*1024,...options})
  } catch (error) {
    if (error.stdout) process.stdout.write(error.stdout)
    if (error.stderr) process.stderr.write(error.stderr)
    fail(stepName,error)
  }
}

// 1. Browser suites. Development first since it reuses the dev server and
// fails fast on source-level breakage; built then verifies what ships.
step('development browser suite')
{
  const {stdout}=await run('node',['scripts/smoke.mjs'],'development suite')
  console.log(stdout.trim().split('\n').pop())
}
step('stamping staged assets and dist baseline')
await run('node',['scripts/stamp.mjs','--stage'],'stamp --stage')
const {stdout:label}=await run('node',['scripts/stamp.mjs','--write'],'stamp --write')
const build=label.trim().replace('Build ','')
console.log(build)
step('built browser suite')
{
  const {stdout}=await run('node',['scripts/smoke.mjs','--built'],'built suite')
  console.log(stdout.trim().split('\n').pop())
}

// 2. Upload. The output lands in a file so the deployment id is parsed from
// one captured stream, never re-invoked - re-invoking once meant redeploying.
step('uploading to Vercel')
let deploymentId,deploymentUrl
{
  const out=join(scratch,'deploy-output.txt')
  try {
    execFileSync('sh',['-c',`vercel deploy --prod --skip-domain > ${JSON.stringify(out)} 2>&1`],{cwd:root,stdio:'inherit'})
  } catch (error) {
    console.error(readFileSync(out,'utf8').slice(-2000))
    fail('vercel deploy',error)
  }
  const text=readFileSync(out,'utf8')
  process.stdout.write(text.split('\n').slice(0,4).join('\n')+'\n')
  deploymentId=text.match(/dpl_[A-Za-z0-9]+/)?.[0]
  deploymentUrl=text.match(/https:\/\/[a-z0-9-]+-[a-z0-9]+-[a-z0-9-]+\.vercel\.app/)?.[0]
  if (!deploymentId || !deploymentUrl) fail('vercel deploy',new Error('could not parse deployment id or url from captured output'))
  if (!text.includes('"readyState": "READY"') && !text.includes('READY')) fail('vercel deploy',new Error('deployment did not report READY'))
}
console.log(deploymentId)

// 3. Byte verification. The candidate must serve exactly what the local
// build produced: HTML, the four hashed assets and the social image.
step('byte-verifying candidate')
async function vercelCurl(path) {
  const {stdout}=await runFile('vercel',['curl',`${deploymentUrl}${path}`,'--deployment',deploymentId],{cwd:root,maxBuffer:64*1024*1024,encoding:'buffer'})
  return stdout
}
async function compare(path,localFile) {
  const remote=await vercelCurl(path)
  const local=readFileSync(join(root,localFile))
  if (!remote.equals(local)) throw new Error(`${path} differs from ${localFile} (${remote.length} vs ${local.length} bytes)`)
  console.log('ok',path)
}
try {
  await compare('/','dist/index.html')
  const html=readFileSync(join(root,'dist/index.html'),'utf8')
  const assets=[...new Set([...html.matchAll(/\/(assets\/[A-Za-z0-9._-]+)/g)].map(match=>match[1]))]
  if (assets.length!==4) throw new Error(`expected 4 hashed assets in dist html, found ${assets.length}`)
  for (const asset of assets) await compare('/'+asset,join('dist',asset))
  await compare('/og-image.png','dist/og-image.png')
} catch (error) {
  fail('byte verification',error)
}

// 4. Live API on the candidate before promotion.
step('probing candidate api')
{
  const body=await vercelCurl('/api/wishlist?name=mxmilkiib')
  try {
    const data=JSON.parse(body.toString())
    if (!data.items?.length) throw new Error('empty items')
    console.log(`ok - ${data.total} releases`)
  } catch (error) {
    fail('candidate api',error)
  }
}

// 5. Promote, teach the harness the new build, wait for propagation.
step('promoting')
{
  const {stdout,stderr}=await run('vercel',['promote',deploymentId],'promote')
  console.log((stdout+stderr).trim().split('\n').pop())
}
step('updating EXPECTED_BUILD')
{
  const file=join(root,'scripts/production.mjs')
  const source=readFileSync(file,'utf8')
  const updated=source.replace(/const EXPECTED_BUILD='[0-9a-f]{10}'/,`const EXPECTED_BUILD='${build}'`)
  if (updated===source) fail('EXPECTED_BUILD update',new Error('constant not found'))
  writeFileSync(file,updated)
  console.log(build)
}
step('waiting for propagation')
{
  const start=Date.now()
  let propagated=false
  while (Date.now()-start<120000) {
    try {
      const html=await fetch(ORIGIN,{signal:AbortSignal.timeout(8000)}).then(r=>r.text())
      if (html.includes(`Build ${build}`)) { propagated=true; break }
    } catch { /* The edge answers what it answers; keep polling. */ }
    await new Promise(resolve=>setTimeout(resolve,4000))
  }
  if (!propagated) fail('propagation',new Error('production still serves the previous build after two minutes'))
  console.log('propagated')
}

// 6. Production harness.
step('production harness')
{
  const {stdout}=await run('node',['scripts/production.mjs'],'production harness')
  console.log(stdout.trim().split('\n').slice(-2).join('\n'))
}

console.log(`
Deployed build ${build} as ${deploymentId}.

Manual steps remaining:
- write the deployment log entry in PROJECT_STATUS.md
- commit the record (scripts/production.mjs now carries the new EXPECTED_BUILD)`)
