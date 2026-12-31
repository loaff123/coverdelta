import {solve,parse,csv} from './engine.mjs'
import {demo,identical,disjoint,missing,strip} from './cases.mjs'

const $=id=>document.getElementById(id)
const put=(id,s)=>$(id).textContent=s
const text=Array.from(document.querySelectorAll('[data-cn]'),el=>[el,el.textContent])
const cases={demo,identical,disjoint,missing,strip}
const map=$('map'),ctx=map.getContext('2d')
let report,preset='demo',choice=preset,zh=false,index=0,version=0
const t=(en,cn)=>zh?cn:en
const fmt=x=>Math.abs(x)<5e-8?'0.00':Math.abs(x)<.005?x.toExponential(1):x.toFixed(2)
const ppm=()=>t(' pp',' 个百分点')
const unknown=()=>t('Missing','缺失')
const rgb=x=>{
  const a=x<=50?[236,242,220]:[107,180,172]
  const b=x<=50?[107,180,172]:[24,73,105]
  return 'rgb('+a.map((v,i)=>Math.round(v+(b[i]-v)*(x<=50?x:x-50)/50)).join(',')+')'
}
function plot(){
  const {low,high,separate:[l,r],uniform}=report
  const end=Math.min(100,Math.max(1,Math.ceil(Math.max(-l,r,Math.abs(l),Math.abs(r)))))
  const pos=x=>Math.max(0,Math.min(100,50+50*x/end))
  for(const [id,x,y] of [['outer',l,r],['inner',low,high]]){
    $(id).style.left=pos(x)+'%'
    $(id).style.width=(pos(y)-pos(x))+'%'
  }
  $('dot').hidden=uniform===null
  if(uniform!==null)$('dot').style.left=pos(uniform)+'%'
  put('x0','−'+end)
  put('x1','+'+end+ppm())
  put('low',fmt(low));put('high',fmt(high))
  put('separate',fmt(l)+' … '+fmt(r))
  put('joint',fmt(low)+' … '+fmt(high))
  put('uniform',uniform===null?t('Unavailable','不可用'):fmt(uniform))
  const eps=1e-6
  const verdict=low>eps?t('A has the higher share.','A 的覆盖率更高。'):
    high< -eps?t('B has the higher share.','B 的覆盖率更高。'):
    low< -eps&&high>eps?t('Either zone could have the higher share.','任一区域的覆盖率都可能更高。'):
    low>=-eps&&high<=eps?t('The shares agree within numerical precision.','数值精度内两者覆盖率相等。'):
    t('The interval reaches zero.','区间触及零。')
  put('status',verdict)
  const n=report.missing
  put('uncertainty',n?t(n===1?'One missing pixel intersects a zone.':n+' missing pixels intersect the zones.','有 '+n+' 个缺失像元涉及这两个区域。'):
    t('Values are clipped to 0–100%. Units above are percentage points.','取值限制为 0% 到 100%，差值单位为百分点。'))
  $('error').value=report.input.error
  put('tolerance','±'+report.input.error+ppm())
}
function draw(){
  const {grid,a,b}=report.input
  const w=grid[0].length,h=grid.length
  const field=$('field')
  const width=field.clientWidth-2*parseFloat(getComputedStyle(field).paddingLeft)
  const size=Math.min(width/w,Math.min(540,width*1.08)/h)
  const W=size*w,H=size*h,ratio=Math.max(2,devicePixelRatio)
  map.style.width=W+'px';map.style.height=H+'px'
  map.width=Math.max(1,Math.round(W*ratio));map.height=Math.max(1,Math.round(H*ratio))
  ctx.setTransform(map.width/W,0,0,map.height/H,0,0)
  const rect=(i,pad=0)=>[i%w*size+pad,Math.floor(i/w)*size+pad,size-2*pad,size-2*pad]
  for(let i=0;i<w*h;i++){
    const x=grid[Math.floor(i/w)][i%w]
    const [u,v]=rect(i)
    ctx.fillStyle=x===null?'#d8dce1':rgb(x)
    ctx.fillRect(u,v,size+.3,size+.3)
    if(x===null){
      ctx.beginPath()
      for(let j=0;j<2*size;j+=9){
        ctx.moveTo(u+Math.max(0,j-size),v+Math.min(j,size))
        ctx.lineTo(u+Math.min(j,size),v+Math.max(0,j-size))
      }
      ctx.strokeStyle='#63717b';ctx.lineWidth=1;ctx.stroke()
    }
    if(size>12){
      ctx.strokeStyle='#173b4d45';ctx.lineWidth=.5;ctx.strokeRect(...rect(i))
    }
  }
  const zones=[[a,'#ff994d',false],[b,'#66ffdc',true]]
  ctx.lineJoin='round'
  for(const [polygon,color,dashed] of zones){
    ctx.beginPath()
    polygon.forEach(([x,y])=>ctx.lineTo(x*size,y*size))
    ctx.closePath()
    if(dashed)ctx.setLineDash([8,5])
    ctx.strokeStyle='#112833';ctx.lineWidth=5;ctx.stroke()
    ctx.strokeStyle=color;ctx.lineWidth=2.7;ctx.stroke()
    ctx.setLineDash([])
  }
  if(size>6){
    ctx.strokeStyle='#102e38';ctx.lineWidth=4;ctx.strokeRect(...rect(index,2))
    ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.strokeRect(...rect(index,2))
  }else{
    const [x,y]=rect(index)
    ctx.beginPath();ctx.arc(x+size/2,y+size/2,5,0,Math.PI*2)
    ctx.strokeStyle='#102e38';ctx.lineWidth=4;ctx.stroke()
    ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke()
  }
}
function inspect(){
  const {grid}=report.input,w=grid[0].length
  const y=Math.floor(index/w),x=index%w,v=grid[y][x]
  const name=t('Row '+(y+1)+' · Col '+(x+1),'第 '+(y+1)+' 行 · 第 '+(x+1)+' 列')
  $('jump').hidden=Math.max(w,grid.length)<=12
  $('ix').max=w
  $('iy').max=grid.length
  $('ix').value=x+1
  $('iy').value=y+1
  put('cell',name)
  put('pixel',v===null?unknown():v+'%')
  put('selected',name+' · '+$('pixel').textContent)
  $('value').value=v??''
  const {parts,min,max}=report.cells[index]
  $('parts').replaceChildren()
  for(const [i,label] of [t('A only','仅 A'),t('B only','仅 B'),t('Both','交集'),t('Neither','区域外')].entries()){
    const k=(i+1)%4
    const tr=document.createElement('tr'),th=document.createElement('th')
    th.textContent=label;th.scope='row';tr.append(th)
    for(const series of [parts,min,max]){
      const td=document.createElement('td')
      td.textContent=fmt(series[k]*100)
      tr.append(td)
    }
    $('parts').append(tr)
  }
  draw()
}
function render(){
  const {grid}=report.input
  const source=choice==='demo'?t('USGS NLCD 2021 · Washington Monument vicinity · 30 m pixels · Illustrative zones','USGS NLCD 2021 · 华盛顿纪念碑周边 · 30 米像元 · 假设区域'):
    choice==='custom'?t('Custom input','自定义输入'):t('Simulated example','模拟示例')
  put('origin',source+' · '+grid[0].length+' × '+grid.length)
  for(const key of ['areaA','areaB','overlap'])put(key,fmt(report[key]))
  for(const key of ['aRange','bRange'])put(key,report[key].map(fmt).join(' … ')+'%')
  $('example').value=choice
  plot();inspect()
}
function update(input,name='custom',focus=false){
  report=solve(input)
  version++
  choice=name
  if(focus){
    const {cells}=report
    index=cells.reduce((best,c,i)=>c.parts[3]*(1-c.parts[3])>cells[best].parts[3]*(1-cells[best].parts[3])?i:best,0)
  }
  $('notice').hidden=true
  render()
}
function load(name){preset=name;update(cases[name],name,true)}
$('example').onchange=e=>load(e.target.value)
$('reset').onclick=()=>load(preset)
$('swap').onclick=()=>{
  const {a,b}=report.input
  update({...report.input,b:a,a:b})
}
$('error').oninput=e=>update({...report.input,error:+e.target.value},choice)
map.onclick=e=>{
  const {grid}=report.input,w=grid[0].length,h=grid.length
  const rect=map.getBoundingClientRect()
  const x=Math.floor((e.clientX-rect.x)*w/rect.width),y=Math.floor((e.clientY-rect.y)*h/rect.height)
  if(x>=0&&x<w&&y>=0&&y<h){index=y*w+x;inspect()}
}
map.onkeydown=e=>{
  const {grid}=report.input,w=grid[0].length,h=grid.length,x=index%w
  const dest={ArrowLeft:index-(x>0),ArrowRight:index+(x<w-1),ArrowUp:index>=w?index-w:index,
    ArrowDown:index+w<w*h?index+w:index,Home:0,End:w*h-1}[e.key]
  if(Number.isInteger(dest)){e.preventDefault();index=dest;inspect()}
}
$('jump').onsubmit=e=>{
  e.preventDefault()
  index=(+$('iy').value-1)*report.input.grid[0].length+(+$('ix').value-1)
  inspect()
}
function setPixel(value){
  const input=structuredClone(report.input),w=input.grid[0].length
  input.grid[Math.floor(index/w)][index%w]=value
  update(input)
}
$('pixelForm').onsubmit=e=>{e.preventDefault();setPixel(+$('value').value)}
$('clear').onclick=()=>setPixel(null)
$('lang').onclick=()=>{
  zh=!zh
  document.documentElement.lang=t('en','zh-CN')
  document.title=t('CoverDelta · Land cover comparison','CoverDelta · 地表覆盖率比较')
  for(const [el,en] of text)el.textContent=t(en,el.dataset.cn)
  $('lang').lang=t('zh-CN','en')
  put('lang',t('简中','English'))
  map.setAttribute('aria-label',t('Coverage grid','覆盖率网格'))
  $('example').setAttribute('aria-label',t('Example','示例'))
  $('notice').hidden=true
  render()
}
$('method').onclick=()=>$('guide').showModal()
$('edit').onclick=()=>{
  const {a,b,error,grid}=report.input
  $('source').value='{"a":'+JSON.stringify(a)+',\n"b":'+JSON.stringify(b)+',\n"error":'+error+',\n"grid":[\n'+grid.map(row=>JSON.stringify(row)).join(',\n')+'\n]}'
  $('invalid').hidden=true
  $('editor').showModal()
}
$('cancel').onclick=()=>$('editor').close()
const limit=16*1024*1024
function message(id,reason){
  put(id,t('Invalid input. Check the JSON, percentages and polygon geometry. Limit 16 MiB.','输入无效，请检查 JSON 格式、百分比和多边形。文件上限 16 MiB。')+(reason instanceof SyntaxError?'':' '+reason.message))
  $(id).hidden=false
}
$('apply').onclick=()=>{
  try{
    const raw=$('source').value
    if(new Blob([raw]).size>limit)throw Error()
    update(parse(raw),'custom',true)
    $('editor').close()
  }catch(e){message('invalid',e)}
}
$('import').onchange=async e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(!file)return
  const job=++version
  try{
    if(file.size>limit)throw Error()
    const raw=parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()))
    if(job===version)update(raw?.input??raw,'custom',true)
  }catch(err){if(job===version)message('notice',err)}
}
function download(ext,s){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([s],{type:ext==='csv'?'text/csv':'application/json'}))
  a.download='coverdelta.'+ext
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('json').onclick=()=>download('json',JSON.stringify(report)+'\n')
$('csv').onclick=()=>download('csv',csv(report))
load('demo')
new ResizeObserver(draw).observe($('field'))
