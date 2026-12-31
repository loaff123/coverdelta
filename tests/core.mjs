import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {solve,csv,parse} from '../engine.mjs'
import {demo,identical,disjoint,missing,strip} from '../cases.mjs'

const near=(x,y)=>assert(Math.abs(x-y)<1e-8,[x,y])
const rect=(x,r)=>[[x,0],[r,0],[r,1],[x,1]]
const half={a:rect(0,.5),b:rect(.5,1),grid:[[50]],error:0}
const h=solve(half)
assert.deepEqual([h.low,h.uniform,h.high],[-100,0,100])
const shared=solve({...half,b:half.a})
assert.deepEqual([shared.low,shared.high,shared.separate],[0,0,[-100,100]])
assert.equal(solve({...half,grid:[[50,null]]}).missing,0)
assert.equal(solve(missing).uniform,null)
assert.equal(csv(solve(missing)).split('\n')[1].split(',')[2],'')
const full={a:[[0,0],[.1,0],[0,1]],b:[[0,1],[.1,0],[1,1]],grid:[[100]],error:0}
const thin={a:[[0,.881],[128,1.119],[127.999,1.12]],b:[[0,.881],[128,1.119],[127.998,1.12]],
  grid:Array.from({length:2},()=>Array(128).fill(100)),error:0}
const s=solve(strip)
assert.deepEqual([s.low,s.high,...s.separate],[5,25,-5,35])
const samples=[demo,identical,disjoint,missing,strip,half,full,thin]
for(const d of samples){
  const r=solve(d)
  for(const [a,b] of [r.aRange,r.bRange])assert(0<=a&&a<=b&&b<=100)
  assert(r.separate[0]<=r.low&&r.low<=r.high&&r.high<=r.separate[1])
  const reversed=solve({...d,a:d.a.toReversed(),b:d.b.toReversed()})
  const swap=solve({...d,a:d.b,b:d.a})
  const more=solve({...d,error:100})
  const shift=p=>p.map(([x,y])=>[x,Math.round(y*1000+1000)/1000])
  const shifted=solve({...d,a:shift(d.a),b:shift(d.b),grid:[Array(d.grid[0].length).fill(null),...d.grid]})
  for(const key of ['low','high']){
    near(r[key],reversed[key])
    near(r[key],shifted[key])
    near(r[key],-swap[key==='low'?'high':'low'])
  }
  assert(more.low<=r.low+1e-8&&more.high>=r.high-1e-8)
}
const copy=structuredClone(demo),before=solve(copy)
copy.grid[0][0]=99
assert.equal(before.input.grid[0][0],14)
const invalid=[null,{}, {...half,extra:1},...[[],[[]],[[10],[11,null]],[[undefined]],[[100.1]],[Array(1)],Array(1),
  [Array(129).fill(1)],[[true]],[['99']]].map(grid=>({...half,grid})),
  ...[null,.1,101,-1].map(error=>({...half,error})),
  ...[[],[[0,0],[0,1]],[[0,0],[1,1],[1,0],[0,1]],rect(0,.009),rect(0,1.001),rect(0,.1001),
    [[0,0],[1,0],[.5,0],[1,1]], [...half.a,half.a[0]],Array(65).fill([0,0]),
    [[0,0],Array(2),[1,1]]].map(a=>({...half,a}))]
for(const d of invalid)assert.throws(()=>solve(d))
assert.equal(solve({...half,a:rect(0,.01)}).areaA,.01)
const bad=['{"a":1,"\\u0061":2}','{"a":0.11111}','{"a":1e0}','{"input":{"a":1e0}}']
for(const s of bad)assert.throws(()=>parse(s))
function fail(args,input,pattern){
  const r=spawnSync(process.execPath,['cli.mjs',...args],{input,encoding:'utf8'})
  assert.equal(r.status,1);assert.equal(r.stdout,'');assert.match(r.stderr,pattern)
}
fail(['-'],Buffer.from([255]),/utf-8/i)
fail(['-'],Buffer.alloc(2**24+1,32),/16 MiB/)
fail(['--batch'],JSON.stringify(Array(101).fill(half)),/100 inputs/)
fail(['--batch'],JSON.stringify(Array(7).fill({...half,grid:Array(128).fill(Array(128).fill(40))})),/100,000/)
console.log(JSON.stringify({invarianceCases:samples.length,rejected:invalid.length+bad.length+4,
  adjacent:[h.low,h.uniform,h.high],identical:[shared.low,shared.high],separate:shared.separate},null,2))
