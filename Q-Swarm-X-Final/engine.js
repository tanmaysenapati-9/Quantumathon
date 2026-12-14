// Warehouse coordinates are grid cells. Drone coordinates are continuous metres.
const racks=[3,9].flatMap(y=>[4,10,16,22].map(x=>[x,y]))
const blocked=(x,y)=>racks.some(([a,b])=>x>=a&&x<a+3&&y>=b&&y<b+4)
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
function path(a,b,air){
 if(air)return [a,b]
 const start=a.map(Math.round), queue=[[start]], seen=new Set([String(start)])
 for(const route of queue){
  const [x,y]=route.at(-1)
  if(x===b[0]&&y===b[1])return dist(a,start)>0?[a,...route]:route
  for(const p of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]){
   if(p[0]<1||p[0]>27||p[1]<1||p[1]>14||blocked(...p)||seen.has(String(p)))continue
   seen.add(String(p));queue.push([...route,p])
  }
 }
 throw Error('Unreachable target')
}
function lengthOf(route){return route.reduce((s,p,i)=>i?s+dist(route[i-1],p):0,0)}
function greedy(C){
 const used=new Set()
 return C.map(row=>{
  let j=-1
  row.forEach((v,k)=>{if(!used.has(k)&&(j<0||v<row[j]))j=k})
  used.add(j);return j
 })
}
function hungarian(C){
 const n=C.length,zeros=()=>Array(n+1).fill(0)
 const u=zeros(),v=zeros(),p=zeros(),way=zeros(),ans=[]
 for(let i=1;i<=n;i++){
  p[0]=i
  let j=0,min=zeros().fill(Infinity),seen=zeros()
  do{
   seen[j]=1
   let k=p[j],delta=Infinity,next=0
   for(let t=1;t<=n;t++)if(!seen[t]){
    let cur=C[k-1][t-1]-u[k]-v[t]
    if(cur<min[t]){min[t]=cur;way[t]=j}
    if(min[t]<delta){delta=min[t];next=t}
   }
   for(let t=0;t<=n;t++)if(seen[t]){u[p[t]]+=delta;v[t]-=delta}else min[t]-=delta
   j=next
  }while(p[j])
  do{let k=way[j];p[j]=p[k];j=k}while(j)
 }
 for(let j=1;j<=n;j++)ans[p[j]-1]=j-1
 return ans
}
const cost=(C,a)=>a.reduce((s,j,i)=>s+C[i][j],0)
// One QAOA layer. Each bit enables a swap in an ordered chain.
// Enumerate amplitudes, tune angles by expected energy, decode the mode.
function simulateLayer(energies, minimum, span, beta, gamma) {
 const scale = Math.sqrt(energies.length)
 const phases = energies.map(energy => -gamma * (energy - minimum) / span)
 const real = phases.map(angle => Math.cos(angle) / scale)
 const imaginary = phases.map(angle => Math.sin(angle) / scale)
 const cosine = Math.cos(beta)
 const sine = Math.sin(beta)
 for (let bit = 1; bit < energies.length; bit *= 2) {
  for (let left = 0; left < energies.length; left++) {
   if (left & bit) continue
   const right = left + bit
   const leftReal = real[left]
   const leftImaginary = imaginary[left]
   real[left] = cosine * leftReal + sine * imaginary[right]
   imaginary[left] = cosine * leftImaginary - sine * real[right]
   real[right] = cosine * real[right] + sine * leftImaginary
   imaginary[right] = cosine * imaginary[right] - sine * leftReal
  }
 }
 return real.map((value, index) => value ** 2 + imaginary[index] ** 2)
}

function qaoa(energies) {
 const minimum = Math.min(...energies)
 const span = Math.max(...energies) - minimum
 if (span === 0) return { mode: 0, skipped: true }
 let bestExpected = Infinity
 let best
 for (const gamma of [0.8, 1.6, 2.4, 3.2, 4.0]) {
  for (const beta of [-0.25, -0.5, -0.75]) {
   const probabilities = simulateLayer(energies, minimum, span, beta, gamma)
   const expected = probabilities.reduce((sum, p, i) => sum + p * energies[i], 0)
   if (expected < bestExpected) {
    bestExpected = expected
    const mode = probabilities.indexOf(Math.max(...probabilities))
    best = { gamma, beta, probabilities, mode, skipped: false }
   }
  }
 }
 return best
}
function solve(C,m){
 const start=performance.now(),n=C.length
 const trace = []
 let a=m===2?hungarian(C):greedy(C),passes=0,accepted=0
 if(m===0&&n>1)for(let shift=0;shift<n;shift+=3){
  const bits=Math.min(4,n-1)
  const variants=Array.from({length:1<<bits},(_,mask)=>{
   const copy=a.slice()
   for(let k=0;k<bits;k++)if(mask&(1<<k)){
    let i=(shift+k)%n,j=(i+1)%n
    ;[copy[i],copy[j]]=[copy[j],copy[i]]
   }
   return copy
  })
  const E=variants.map(v=>cost(C,v))
  const circuit = qaoa(E)
  const idx = circuit.mode
  trace.push({ ...circuit, bits, shift, costs: E, input: a.slice(), output: variants[idx], accepted: E[idx] < E[0] })
  passes++
  if(E[idx]<E[0]){a=variants[idx];accepted++}
 }
 return {a,trace,total:cost(C,a),ms:performance.now()-start,bits:Math.min(4,n-1),passes,accepted}
}
function layout(n,air){
 const starts=[[2,3],[8,6],[14,2],[21,4],[27,6],[3,11],[12,13],[20,10],[17,7],[8,12],[26,12],[6,1],[15,11],[1,7],[25,2],[10,8],[4,14],[18,1],[22,13],[13,5]]
 const goals=[[8,2],[5,8],[15,6],[25,1],[23,8],[7,13],[15,9],[26,13],[18,13],[2,8],[11,1],[26,5],[19,3],[9,10],[13,7],[3,5],[21,11],[10,14],[17,2],[1,13]]
 if(!air)return [starts.slice(0,n),goals.slice(0,n)]
 const list=Array.from({length:n},(_,i)=>i)
 return [list.map(i=>[2+24*i/(n-1),i%2?14:12.6]),list.map(i=>[14+9*Math.sin(2*Math.PI*i/n),6.5-5*Math.cos(2*Math.PI*i/n)])]
}
