// Smallest distance threshold that admits a perfect bipartite matching.
function bottleneck(matrix) {
 const levels=[...new Set(matrix.flat())].sort((a,b)=>a-b)
 function match(limit){
  const owner=Array(matrix.length).fill(-1)
  function augment(i,seen){
   for(let j=0;j<owner.length;j++){
    if(seen[j]||matrix[i][j]>limit)continue
    seen[j]=true
    if(owner[j]===-1||augment(owner[j],seen)){owner[j]=i;return true}
   }
   return false
  }
  for(let i=0;i<owner.length;i++)if(!augment(i,[]))return null
  const slots=[]
  owner.forEach((i,j)=>slots[i]=j)
  return slots
 }
 let low=0,high=levels.length-1
 while(low<high){
  const mid=(low+high)>>1
  if(match(levels[mid]))high=mid
  else low=mid+1
 }
 return match(levels[low])
}
function assess(assignments,limits){
 const lengths=assignments.map(a=>dist(a.from,a.to))
 const longest=Math.max(...lengths),duration=longest/limits.speed
 let closest={distance:Infinity,pair:[],fraction:0}
 for(let i=0;i<assignments.length;i++)for(let j=0;j<i;j++){
  const a=assignments[i],b=assignments[j]
  const d=a.from.map((v,k)=>v-b.from[k])
  const v=a.to.map((x,k)=>x-b.to[k]-d[k])
  const squared=v[0]**2+v[1]**2
  const fraction=squared?Math.max(0,Math.min(1,-(d[0]*v[0]+d[1]*v[1])/squared)):0
  const gap=Math.hypot(d[0]+fraction*v[0],d[1]+fraction*v[1])
  if(gap<closest.distance)closest={distance:gap,pair:[a.drone,b.drone],fraction}
 }
 closest.time=closest.fraction*duration
 return {assignments,distance:lengths.reduce((a,b)=>a+b,0),longest,duration,closest,
  minimumCenterSpacing:closest.distance,passes:closest.distance+1e-9>=limits.spacing&&duration<=limits.deadline+1e-9}
}
function planCue(fleet,goals,limits){
 const matrix=fleet.map(a=>goals.map(g=>dist(a.point,g)))
 const brief=(slots)=>assess(slots.map((slot,i)=>({from:fleet[i].point,to:goals[slot],drone:fleet[i].id,slot:slot+1})),limits)
 const exact=brief(hungarian(matrix)),shortest=brief(bottleneck(matrix))
 const hybrid=solve(matrix,0)
 const chosen=limits.method==='time'?shortest:limits.method==='quantum'?brief(hybrid.a):exact
 let final=chosen,repair='Original assignment'
 if(!chosen.passes){
  for(const candidate of [exact,shortest]){
   if(candidate.passes){final=candidate;repair='Feasible alternative assignment';break}
  }
  if(!final.passes){
   const slots=chosen.assignments.map(a=>a.slot-1)
   for(const id of chosen.closest.pair){
    const i=fleet.findIndex(a=>a.id===id)
    for(let j=0;j<slots.length;j++){
     const alternate=slots.slice()
     ;[alternate[i],alternate[j]]=[alternate[j],alternate[i]]
     const candidate=brief(alternate)
     if(candidate.passes){final=candidate;repair='Swapped targets to satisfy constraints';break}
    }
    if(final.passes)break
   }
  }
 }
 const summary=cue=>({distance:cue.distance,longest:cue.longest,duration:cue.duration,passes:cue.passes})
 return {...final,repair,original:summary(chosen),comparison:[summary(exact),summary(shortest)],trace:hybrid.trace,goals}
}
function outlineGeometry(points){
 const lengths=points.map((p,i)=>dist(p,points[(i+1)%points.length]))
 const offsets=[0]
 for(const len of lengths)offsets.push(offsets.at(-1)+len)
 const perimeter=offsets.at(-1)
 function at(s){let edge=0;while(edge<points.length-1&&s>=offsets[edge+1])edge++
  const f=lengths[edge]?(s-offsets[edge])/lengths[edge]:0
  return points[edge].map((x,k)=>x+f*(points[(edge+1)%points.length][k]-x))}
 return {lengths,offsets,perimeter,at}
}
function recoverShow(plan,missing){
 const incoming=plan.cues[0].assignments.filter(a=>a.drone!==missing)
 const g=outlineGeometry(plan.outlines[1])
 // Anchor sharp corners, then distribute extra slots across the longest gaps.
 const corners=plan.outlines[1].map((p,i,pts)=>{
  const prev=pts[(i+pts.length-1)%pts.length],next=pts[(i+1)%pts.length]
  const denominator=dist(prev,p)*dist(p,next)
  const cosine=denominator?((p[0]-prev[0])*(next[0]-p[0])+(p[1]-prev[1])*(next[1]-p[1]))/denominator:1
  return {offset:g.offsets[i],angle:Math.acos(Math.max(-1,Math.min(1,cosine)))}
 }).filter(v=>v.angle>0.45).sort((a,b)=>b.angle-a.angle)
 let offsets=[...new Set(corners.map(v=>v.offset))].slice(0,incoming.length).sort((a,b)=>a-b)
 if(!offsets.length)offsets=[0]
 const gaps=offsets.map((v,i)=>(i+1<offsets.length?offsets[i+1]:offsets[0]+g.perimeter)-v)
 const pieces=gaps.map(()=>1)
 for(let extra=incoming.length-offsets.length;extra>0;extra--){
  const lengths=gaps.map((v,i)=>v/pieces[i]);pieces[lengths.indexOf(Math.max(...lengths))]++
 }
 const locations=offsets.flatMap((v,i)=>Array.from({length:pieces[i]},(_,j)=>(v+gaps[i]*j/pieces[i])%g.perimeter))
 const dropoutSlot=plan.cues[1].assignments.find(a=>a.drone===missing).slot
 const baseline=plan.cues[1].assignments.filter(a=>a.drone!==missing)
 const cue=planCue(incoming.map(a=>({id:a.drone,point:a.to})),locations.map(g.at),plan.limits)
 cue.recovery={missing,dropoutSlot,beforeGap:2*g.perimeter/plan.count,afterGap:Math.max(...gaps.map((v,i)=>v/pieces[i])),before:assess(baseline,plan.limits).distance}
 return cue
}
function advancedShow(outlines,count,limits){
 const model=createShowPlan(outlines,count,2)
 model.algorithm={time:'Bottleneck assignment',quantum:'Simulated hybrid QAOA',distance:'Hungarian assignment'}[limits.method]
 model.version=2;model.limits=limits
 let fleet=model.startingPositions.map((point,i)=>({id:i+1,point}))
 model.cues=outlines.map(shape=>{
  const cue=planCue(fleet,sampleOutline(shape,count),limits)
  fleet=cue.assignments.map(a=>({id:a.drone,point:a.to}))
  return cue
 })
 return model
}
