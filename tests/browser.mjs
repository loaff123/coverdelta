import {chromium} from "playwright"
import {createServer} from "node:http"
import {mkdirSync,readFileSync} from "node:fs"
import {resolve} from "node:path"
import {createRequire} from "node:module"
import {execFileSync} from "node:child_process"
import assert from "node:assert/strict"
import {demo,identical,disjoint,missing,strip} from "../cases.mjs"

const dir=resolve(process.env.CAPTURE||"dist/shots")
mkdirSync(dir,{recursive:true})
const root=resolve(process.env.STATIC_ROOT||".")
const files=["index.html","style.css","app.mjs","engine.mjs","cases.mjs","parse.mjs","geometry.mjs","LICENSE"]
const disk=f=>readFileSync(resolve(root,f))
const prefix="/coverdelta/"
let url=process.argv[2], server
if(!url){
  server=createServer((req,res)=>{
    const f=req.url.slice(prefix.length)||"index.html"
    if(!req.url.startsWith(prefix)||!files.includes(f))return res.writeHead(404).end()
    const mime=f.endsWith(".json")?"application/json":f.endsWith(".mjs")?"text/javascript":f==="LICENSE"?"text/plain":f.endsWith(".css")?"text/css":"text/html"
    res.writeHead(200,{"Content-Type":mime+";charset=utf-8"}).end(disk(f))
  })
  await new Promise(done=>server.listen(0,"127.0.0.1",done))
  url="http://127.0.0.1:"+server.address().port+prefix
}
assert.equal(new URL(url).pathname,prefix)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium"})
console.log("Chromium", browser.version(),process.argv[2]||prefix)
try{
 await Promise.all([1280,390,320].map(async width=>{
  const page=await browser.newPage({viewport:{width,height:width>500?950:844},isMobile:width<500,hasTouch:width<500})
  const errors=[],seen=new Set(), checks=[]
  page.setDefaultTimeout(45000)
  page.on("pageerror",e=>errors.push(e.message))
  page.on("console",m=>{if(["error","warning"].includes(m.type()))errors.push(m.text())})
  page.on("requestfailed",r=>errors.push(r.url()))
  page.on("response",r=>{
    if(r.url().startsWith("blob:"+new URL(url).origin+"/"))return
    const name=r.url().slice(url.length)||"index.html"
    if(!r.ok()||!r.url().startsWith(url)||!files.includes(name))errors.push(r.url())
    else{
      seen.add(name)
      checks.push(r.body().then(b=>b.equals(disk(name))||name).catch(e=>e.message))
    }
  })
  const get=id=>page.locator("#"+id)
  const shot=async label=>page.screenshot({path:resolve(dir,width+"-"+label+".png"),fullPage:true})
  let scans=0,replays=0
  async function audit(){
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const violations=await page.evaluate(async()=>(await axe.run()).violations.map(v=>[v.id,v.impact,v.nodes.map(n=>n.target)]))
    assert.deepEqual(violations,[])
    scans++
  }
  async function save(id){
    const [dl]=await Promise.all([page.waitForEvent("download"),get(id).click()])
    return dl
  }
  async function download(label,expected){
    const file=resolve(dir,width+"-"+label+".json")
    await (await save("json")).saveAs(file)
    const data=JSON.parse(readFileSync(file))
    assert.deepEqual(data.input,expected)
    assert.equal(execFileSync(process.execPath,["cli.mjs","--verify",file],{encoding:"utf8"}).trim(),"Verified")
    replays++
    return data
  }
  const value=id=>get(id).textContent()
  const load=async()=>{
    await page.locator("#low",{hasText:"-16.99"}).waitFor({timeout:15000})
    await page.addScriptTag({path:createRequire(import.meta.url).resolve("axe-core/axe.min.js")})
    assert.equal(await page.locator("html").getAttribute("lang"),"en")
    assert.equal(await value("uniform"),"-7.68")
    assert.equal(await value("high"),"1.19")
    assert.match(await value("origin"),/USGS NLCD 2021/)
  }
  await page.goto(url)
  await load();await audit();await shot("demo")
  await download("demo",demo)
  const cells=await save("csv")
  assert(readFileSync(await cells.path()).equals(execFileSync(process.execPath,["cli.mjs","--csv","-"],{input:JSON.stringify(demo)})))
  await get("method").press("Enter")
  await get("guide").waitFor();await audit();await page.keyboard.press("Escape")
  await get("swap").click()
  assert.equal(await value("low"),"-1.19")
  await get("reset").click()
  await get("map").press("Home");await get("map").press("ArrowRight")
  assert.equal(await value("cell"),"Row 1 · Col 2")
  await get("value").fill("99");await get("set").click()
  assert.equal(await value("pixel"),"99%")
  await get("clear").click()
  assert.equal(await value("pixel"),"Missing")
  await get("example").selectOption("strip")
  assert.equal(await value("low"),"5.00")
  assert.equal(await value("separate"),"-5.00 … 35.00")
  await shot("strip");await download("strip",strip)
  await get("error").press("ArrowRight")
  assert.equal(await value("low"),"4.00")
  for(const [name,input] of Object.entries({identical,disjoint,missing})){
    await get("example").selectOption(name)
    await audit();await shot(name);await download(name,input)
    if(name==="identical")assert.equal(await value("high"),"0.00")
    if(name==="missing")assert.equal(await value("uniform"),"Unavailable")
    if(name==="disjoint")assert.match(await value("status"),/^A has/)
  }
  await get("edit").click();await audit()
  await get("source").fill(JSON.stringify({...demo,a:[[1,1],[3,3],[3,1],[1,3]]}))
  await get("apply").click();await get("invalid").waitFor()
  const wide={...strip,grid:[Array(128).fill(52)]}
  await get("source").fill(JSON.stringify(wide));await get("apply").click()
  await get("ix").fill("128");await get("jump").locator("button").click()
  assert.equal(await value("cell"),"Row 1 · Col 128")
  await audit()
  await get("import").setInputFiles({name:"bad.json",mimeType:"application/json",buffer:Buffer.from("{}")})
  await get("notice").waitFor()
  assert.equal(await value("cell"),"Row 1 · Col 128")
  await get("import").setInputFiles(resolve(dir,width+"-demo.json"))
  await get("notice").waitFor({state:"hidden"})
  assert.equal(await value("low"),"-16.99")
  await get("example").selectOption("demo")
  await get("lang").click()
  assert.equal(await page.locator("html").getAttribute("lang"),"zh-CN")
  await audit();await shot("zh")
  await get("edit").click();await audit();await page.keyboard.press("Escape")
  await page.reload()
  await load()
  const license=await page.locator('a[download="LICENSE.txt"]').evaluate(async a=>{
    const response=await fetch(a.href)
    return response.ok ? Array.from(new Uint8Array(await response.arrayBuffer())) : []
  })
  assert(Buffer.from(license).equals(disk("LICENSE")))
  assert.deepEqual(seen,new Set(files))
  assert.deepEqual((await Promise.all(checks)).filter(x=>x!==true),[])
  assert.deepEqual(errors,[])
  console.log({width,scans,replays,files:files.length,errors})
  await page.close()
 }))
} finally {await browser.close();server?.close()}
