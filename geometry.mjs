// Integer predicates in thousandths of a cell. All products (including
// shoelace sums) stay within the safe integer range at the input limits.
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
function intersects(a,b,c,d){
  for(const i of [0,1]){
    if(Math.max(a[i],b[i])<Math.min(c[i],d[i])||Math.max(c[i],d[i])<Math.min(a[i],b[i]))return false
  }
  const straddles=(p,q,r,s)=>Math.sign(cross(p,q,r))*Math.sign(cross(p,q,s))<=0
  return straddles(a,b,c,d)&&straddles(c,d,a,b)
}
function zone(poly,w,h,mask){
  if(!Array.isArray(poly)||poly.length<3||poly.length>64)throw Error('Expected 3 to 64 vertices')
  const p=Array.from(poly,pair=>{
    if(!Array.isArray(pair)||pair.length!==2||!Array.from(pair).every((v,i)=>
      Number.isFinite(v)&&Math.round(v*1000)/1000===v&&v>=0&&v<=(i?h:w)))
      throw Error('Use in-grid [x,y] with up to three decimals')
    return pair.map(v=>Math.round(v*1000))
  })
  const edges=[],n=p.length
  let twice=0
  for(let i=0;i<n;i++){
    const a=p[i],b=p[(i+1)%n],c=p[(i+2)%n]
    if(a[0]===b[0]&&a[1]===b[1])throw Error('Zero edge or repeated closing point')
    if(!cross(a,b,c)&&(a[0]-b[0])*(c[0]-b[0])+(a[1]-b[1])*(c[1]-b[1])>0)
      throw Error('Backtracking edge')
    for(let j=i+2;j<n;j++){
      if(i===0&&j===n-1)continue
      if(intersects(a,b,p[j],p[(j+1)%n]))throw Error('Self-intersection')
    }
    twice+=a[0]*b[1]-a[1]*b[0]
    if(a[0]!==b[0]){
      const [l,r]=a[0]<b[0]?[a,b]:[b,a]
      edges.push({l,r,mask})
    }
  }
  if(Math.abs(twice)<20000)throw Error('Zone area below 0.01')
  return {edges,area:Math.abs(twice)/2e6}
}
export function overlay(a,b,w,h){
  const A=zone(a,w,h,1),B=zone(b,w,h,2)
  const edges=[...A.edges,...B.edges]
  const cuts=new Set(Array.from({length:w+1},(_,i)=>1000*i))
  // Vertical edges lie on vertex cuts. Other edges also split at row
  // boundaries and at crossings between the two different polygons.
  for(const {l,r} of edges){
    cuts.add(l[0]);cuts.add(r[0])
    for(let y=1000;y<h*1000;y+=1000)
      if(y>Math.min(l[1],r[1])&&y<Math.max(l[1],r[1]))
        cuts.add(l[0]+(y-l[1])*(r[0]-l[0])/(r[1]-l[1]))
  }
  for(const {l,r} of A.edges)for(const {l:p,r:q} of B.edges){
    const t=cross(p,q,l),u=cross(p,q,r)
    if(Math.sign(t)*Math.sign(u)<0&&intersects(l,r,p,q))
      cuts.add(l[0]+(r[0]-l[0])*(t/(t-u)))
  }
  const xs=[...cuts].sort((x,y)=>x-y)
  const cells=Array.from({length:w*h},()=>[0,0,0,0])
  for(let i=1;i<xs.length;i++){
    const x=(xs[i]+xs[i-1])/2,dx=xs[i]-xs[i-1]
    if(dx<1e-10)continue
    const col=Math.floor(x/1000)
    const events=[]
    for(const {l,r,mask} of edges)if(x>l[0]&&x<r[0]){
      const y=l[1]+(r[1]-l[1])*(x-l[0])/(r[0]-l[0])
      events.push({y,mask})
    }
    events.sort((p,q)=>p.y-q.y)
    // Lengths within a slab are affine. Midpoint integration is exact in
    // real arithmetic. Parity bits identify outside, A, B and overlap.
    let k=0,mask=0,prev=0
    for(let j=0;j<h;j++){
      const part=cells[j*w+col],end=(j+1)*1000
      while(k<events.length&&events[k].y<=end){
        const e=events[k++]
        part[mask]+=(e.y-prev)*dx/1e6
        mask^=e.mask
        prev=e.y
      }
      part[mask]+=(end-prev)*dx/1e6
      prev=end
    }
    if(mask||k!==events.length)throw Error('Unbalanced geometry')
  }
  let areaA=0,areaB=0,overlap=0
  for(const p of cells){
    const biggest=p.indexOf(Math.max(...p))
    p[biggest]+=1-p.reduce((x,y)=>x+y,0)
    areaA+=p[1]+p[3];areaB+=p[2]+p[3];overlap+=p[3]
  }
  if(Math.abs(A.area-areaA)>1e-8||Math.abs(B.area-areaB)>1e-8)throw Error('Overlay area drift')
  return {areaA:A.area,areaB:B.area,overlap,cells}
}
