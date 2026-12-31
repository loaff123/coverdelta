import {overlay} from './geometry.mjs'
export {parse} from './parse.mjs'

const percent=v=>Number.isInteger(v)&&v>=0&&v<=100
function validate(input){
  if(!input||Object.getPrototypeOf(input)!==Object.prototype||
    Object.keys(input).length!==4||Object.keys(input).sort().join(',')!=='a,b,error,grid')
    throw Error('Expected grid, a, b and error')
  const {grid,error}=input
  if(!percent(error))throw Error('Error must be an integer from 0 to 100')
  if(!Array.isArray(grid)||grid.length<1||grid.length>128||
     !Array.from(grid).every(row=>Array.isArray(row)&&row.length>0&&row.length<=128&&
       row.length===grid[0].length&&Array.from(row).every(v=>v===null||percent(v))))
    throw Error('Use a rectangular grid up to 128 × 128 with integer percentages or null')
}

// Fill profitable parts up to the allowed ceiling. Fill other parts only
// until the mandatory total is reached. The parts partition one pixel.
function allocate(parts,order,weights,direction,lo,hi){
  const amounts=[0,0,0,0]
  let used=0
  for(const k of order){
    const need=direction*weights[k]>0?hi:lo
    amounts[k]=Math.min(parts[k],Math.max(0,need-used))
    used+=amounts[k]
  }
  return amounts
}
const dot=(p,w)=>p[1]*w[1]+p[2]*w[2]+p[3]*w[3]
export function solve(input){
  validate(input)
  const {a,b,grid,error}=input,w=grid[0].length
  const {areaA,areaB,overlap,cells:capacities}=overlay(a,b,w,grid.length)
  const weights=[0,100/areaA,-100/areaB,100/areaA-100/areaB]
  const ascending=[0,1,2,3].sort((i,j)=>weights[i]-weights[j])
  const descending=ascending.slice().reverse()
  let missing=0,uniform=0,low=0,high=0
  const aRange=[0,0],bRange=[0,0]
  function marginal(range,cap,area,lo,hi){
    range[0]+=Math.max(0,lo-(1-cap))*100/area
    range[1]+=Math.min(hi,cap)*100/area
  }
  const cells=capacities.map((parts,i)=>{
    const v=grid[Math.floor(i/w)][i%w]
    const lo=v===null?0:Math.max(0,v-error)/100
    const hi=v===null?1:Math.min(100,v+error)/100
    if(v===null&&parts[1]+parts[2]+parts[3]>0)missing++
    const min=allocate(parts,ascending,weights,-1,lo,hi)
    const max=allocate(parts,descending,weights,1,lo,hi)
    low+=dot(min,weights)
    high+=dot(max,weights)
    uniform+=dot(parts,weights)*((v??0)/100)
    marginal(aRange,parts[1]+parts[3],areaA,lo,hi)
    marginal(bRange,parts[2]+parts[3],areaB,lo,hi)
    return {parts,min,max}
  })
  // Keep returned intervals nested and ordered at saturation and ties.
  // Check raw errors before projecting roundoff back onto feasible limits.
  const clip=(v,l,h)=>Math.min(h,Math.max(l,v))
  for(const bounds of [aRange,bRange]){
    if(bounds[0]>bounds[1]+1e-8||bounds[1]>100+1e-8)throw Error('Marginal drift')
    bounds[1]=clip(bounds[1],0,100)
    bounds[0]=clip(bounds[0],0,bounds[1])
  }
  const separate=[aRange[0]-bRange[1],aRange[1]-bRange[0]]
  if(low>high+1e-8||low<separate[0]-1e-8||high>separate[1]+1e-8)throw Error('Bound drift')
  low=clip(low,...separate)
  high=clip(high,low,separate[1])
  if(!missing&&(uniform<low-1e-8||uniform>high+1e-8))throw Error('Uniform drift')
  return {input:structuredClone(input),areaA,areaB,overlap,low,high,
    uniform:missing?null:clip(uniform,low,high),separate,
    aRange,bRange,missing,cells}
}

export function csv({input,cells}){
  const labels=['outside','a_only','b_only','both']
  const header=['row_1','col_1','percent','error_pp',...['area','at_low','at_high'].flatMap(s=>labels.map(k=>s+'_'+k))]
  const w=input.grid[0].length
  return [header.join(','),...cells.map(({parts,min,max},i)=>{
    const y=Math.floor(i/w),x=i%w
    return [y+1,x+1,input.grid[y][x]??'',input.error,...parts,...min,...max].join(',')
  })].join('\n')+'\n'
}
