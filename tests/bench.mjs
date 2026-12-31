import {solve} from '../engine.mjs'
import {writeFileSync} from 'node:fs'
import {cpus,arch,platform,release} from 'node:os'
import assert from 'node:assert/strict'
const seed=314157
let state=seed
const rand=n=>Math.floor(((state=Math.imul(state,1664525)+1013904223>>>0)/2**32)*n)
const zone=()=>{
  const a=()=>rand(2400)/1000,b=()=>(5600+rand(2401))/1000
  return [[a(),a()],[b(),a()],[b(),b()],[(3000+rand(2000))/1000,4],[a(),b()]]
}
const grid=(n,missing)=>Array.from({length:n},()=>Array.from({length:n},()=>missing&&rand(12)===0?null:rand(101)))
const experiments=[]
for(const [error,missing] of [[0,false],[5,false],[5,true]]){
  let joint=0, separate=0, narrower=0, available=0, ambiguous=0, inferred=0, gained=0
  for(let i=0;i<100;i++){
    const input={a:zone(),b:zone(),grid:grid(8,missing),error}
    const {low:l,high:h,uniform:u,separate:[a,b]}=solve(input)
    assert(l>=a&&b>=h&&h>=l)
    joint+=h-l
    separate+=b-a
    narrower+=b-a>h-l+1e-6
    const signed=l>1e-6||h< -1e-6
    inferred+=signed
    gained+=signed&&a<=1e-6&&b>=-1e-6
    if(u!==null){
      assert(l<=u&&u<=h)
      available++
      ambiguous+=!signed&&Math.abs(u)>1e-6
    }
  }
  experiments.push({error,missing,n:100,jointMeanPP:joint/100,separateMeanPP:separate/100,
    narrower,uniformAvailable:available,uniformNonzeroWithoutRobustSign:ambiguous,robustSign:inferred,extraSigns:gained})
}
writeFileSync('dist/baseline.json',JSON.stringify({seed,experiments},null,2)+'\n')
const a=[...Array.from({length:62},(_,i)=>[i%2?127.997:0.001,(i*2061+101)/1000]),[127.997,128],[0,128]]
const b=a.map(([x,y])=>[y,x])
const ms=[]
let maxBytes=0
for(let i=0;i<30;i++){
  const input={a,b,grid:grid(128,i%2),error:i}
  const start=performance.now()
  const r=solve(input)
  const size=Buffer.byteLength(JSON.stringify(r))
  ms.push(+(performance.now()-start).toFixed(3))
  maxBytes=Math.max(maxBytes,size)
  assert(r.cells.length===16384&&size<=2**24)
}
const p95=ms.toSorted((a,b)=>a-b)[28],peakMiB=process.resourceUsage().maxRSS/1024
console.log(JSON.stringify({seed,node:process.version,cpu:cpus()[0].model,os:[platform(),release(),arch()],
  ms,p95,peakMiB,maxBytes},null,2))
assert(p95<1000&&peakMiB<400)
