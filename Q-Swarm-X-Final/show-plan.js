const formationPresets = {
 Circle: Array.from({length:64},(_,i)=>[50+35*Math.cos(i*Math.PI/32),50+35*Math.sin(i*Math.PI/32)]),
 Star: Array.from({length:10},(_,i)=>{
  const radius=i%2?16:40, angle=i*Math.PI/5-Math.PI/2
  return [50+radius*Math.cos(angle),50+radius*Math.sin(angle)]
 }),
 Heart: Array.from({length:80},(_,i)=>{
  const t=i*Math.PI/40
  return [50+2.3*16*Math.sin(t)**3,48-2.3*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))]
 })
}
function sampleOutline(points,count) {
 if(points.length<3) throw Error('Add at least three corners to each outline.')
 const lengths=points.map((p,i)=>dist(p,points[(i+1)%points.length]))
 const perimeter=lengths.reduce((sum,v)=>sum+v,0)
 if(perimeter<1) throw Error('Draw a larger outline.')
 const samples=[]
 for(let i=0;i<count;i++){
  let distance=i*perimeter/count,edge=0
  while(edge<points.length-1 && distance>=lengths[edge]) distance-=lengths[edge++]
  const a=points[edge], b=points[(edge+1)%points.length]
  const fraction=lengths[edge]?distance/lengths[edge]:0
  const point=a.map((value,k)=>value+(b[k]-value)*fraction)
  if(samples.some(other=>dist(point,other)<0.01))throw Error('Two slots coincide. Adjust the outline and solve again.')
  samples.push(point)
 }
 return samples
}
function createShowPlan(outlines,count,algorithm) {
 if(!Number.isInteger(count)||count<4||count>64)throw Error('Choose a fleet of 4 to 64 drones.')
 const formations=outlines.map(points=>sampleOutline(points,count))
 let positions=Array.from({length:count},(_,i)=>[5+90*i/(count-1),97])
 const startingPositions=positions
 const cues=formations.map(goals=>{
  const costs=positions.map(p=>goals.map(q=>dist(p,q)))
  const result=solve(costs,algorithm)
  const assignments=result.a.map((slot,id)=>({drone:id+1,slot:slot+1,from:positions[id],to:goals[slot]}))
  positions=assignments.map(a=>a.to)
  // Closest approach over linear, synchronized movement, including both endpoints.
  let separation=Infinity
  for(let i=0;i<count;i++)for(let j=0;j<i;j++){
   const a=assignments[i], b=assignments[j]
   const d=a.from.map((x,k)=>x-b.from[k])
   const v=a.to.map((x,k)=>x-b.to[k]-d[k])
   const vv=v[0]**2+v[1]**2
   const t=vv?Math.max(0,Math.min(1,-(v[0]*d[0]+v[1]*d[1])/vv)):0
   separation=Math.min(separation,Math.hypot(d[0]+t*v[0],d[1]+t*v[1]))
  }
  return {distance:result.total,minimumCenterSpacing:separation,assignments}
 })
 return {version:1,units:'design-grid units',algorithm:algorithm===0?'Browser-simulated hybrid QAOA':'Hungarian minimum distance',count,outlines,startingPositions,cues}
}
