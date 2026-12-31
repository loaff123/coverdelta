import {openSync,readSync,closeSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {solve,csv,parse} from './engine.mjs'
import {demo} from './cases.mjs'

function read(path){
  const fd=path&&path!=='-'?openSync(path,'r'):0
  try{
    const b=Buffer.alloc(2**24+1)
    let size=0
    while(size<b.length){
      const n=readSync(fd,b,size,b.length-size)
      if(!n)break
      size+=n
    }
    if(size===b.length)throw Error('Input exceeds 16 MiB')
    return parse(new TextDecoder('utf8',{fatal:true}).decode(b.subarray(0,size)))
  }finally{if(fd!==0)closeSync(fd)}
}

try{
  const [op,file,...extra]=process.argv.slice(2)
  if(extra.length||file!==undefined&&!['--csv','--verify'].includes(op))throw Error('See --help')
  const show=x=>console.log(JSON.stringify(x))
  if(op==='--help')console.log(`CoverDelta · 地表覆盖率差值
node cli.mjs                 NLCD example / 示例报告
node cli.mjs --example       Example input / 示例输入
node cli.mjs file.json       Compare A and B / 比较两区
node cli.mjs --csv file.json   Allocations / 像素分配
node cli.mjs --verify report.json   Replay / 重算核对
node cli.mjs --summary < file.json   Summary / 简报
Use - in place of a file for stdin / 用 - 从标准输入读取
node cli.mjs --batch < list.json   Up to 100 inputs / 最多 100 组`)
  else if(op==='--batch'){
    const list=read()
    if(!Array.isArray(list)||list.length>100||
       list.reduce((n,x)=>n+(x?.grid?.length??0)*(x?.grid?.[0]?.length??0),0)>100000)
      throw Error('Up to 100 inputs and 100,000 pixels')
    show(list.map(solve))
  }else if(op==='--verify'){
    const report=read(file)
    if(!isDeepStrictEqual(report,solve(report.input)))throw Error('Report differs from replay')
    console.log('Verified')
  }else if(op==='--example')show(demo)
  else if(op==='--csv')process.stdout.write(csv(solve(read(file))))
  else if(!op||op==='--summary'){
    const {cells,input,...summary}=solve(op?read():demo)
    console.log(JSON.stringify(summary,null,2))
  }else show(solve(read(op)))
}catch(e){console.error(e.message);process.exitCode=1}
