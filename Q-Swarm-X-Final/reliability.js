// Each physical mixer gate may be followed by an X error; readout may flip a bit.
// Independent X errors commute with the other qubits' mixer rotations.
function mappedDistribution(pass,reversed,strength,uniform=false){
 const reverse=mask=>{
  let result=0
  for(let k=0;k<pass.bits;k++)result|=((mask>>k)&1)<<(pass.bits-1-k)
  return result
 }
 const physical=pass.costs.map((_,i)=>pass.costs[reversed?reverse(i):i])
 let p=simulateLayer(physical,Math.min(...physical),Math.max(...physical)-Math.min(...physical),pass.beta,pass.gamma)
 for(let bit=0;bit<pass.bits;bit++){
  const gate=strength*.25
  const readout=strength*(uniform?1:bit===0?1:.15)
  const flip=gate+readout-2*gate*readout
  p=p.map((value,i)=>(1-flip)*value+flip*p[i^(1<<bit)])
 }
 return p.map((_,i)=>p[reversed?reverse(i):i])
}
function noiseExperiment(cue,limits,passIndex){
 const pass=cue.trace[passIndex]
 if(!pass||pass.skipped)return null
 const gain=pass.costs.map((_,mask)=>{
  const slots=pass.input.slice()
  for(let k=0;k<pass.bits;k++)if(mask&(1<<k)){
   const i=(pass.shift+k)%slots.length,j=(i+1)%slots.length
   ;[slots[i],slots[j]]=[slots[j],slots[i]]
  }
  const candidate=assess(cue.assignments.map((a,i)=>({...a,to:cue.goals[slots[i]],slot:slots[i]+1})),limits)
  return candidate.passes?Math.max(0,pass.costs[0]-candidate.distance):0
 })
 const rows=[]
 for(const [name,strength,uniform] of [['Ideal',0,true],['Uniform control',.08,true],['Low',.02,false],['Medium',.08,false],['High',.2,false]]){
  const runs=[false,true].map((reversed,which)=>{
   const p=mappedDistribution(pass,reversed,strength,uniform)
   if(strength===0 && p.some((v,i)=>Math.abs(v-pass.probabilities[i])>1e-9))throw Error('Circuit equivalence check failed')
   let seed=19+which,hits=0,saved=0
   for(let shot=0;shot<400;shot++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    let ticket=seed/4294967296,index=0
    while(index<p.length-1 && (ticket-=p[index])>=0)index++
    if(gain[index]>1e-8){hits++;saved+=gain[index]}
   }
   return {hits,saved:saved/400,expected:p.reduce((sum,v,i)=>sum+(gain[i]>1e-8?v:0),0)}
  })
  // Conservative 95% bound using maximum Bernoulli variance for both estimates.
  const delta=(runs[0].hits-runs[1].hits)/400
  const rank=Math.abs(delta)<=1.96*Math.sqrt(.5/400)?'Tie within uncertainty':delta>0?'Direct mapping':'Reversed mapping'
  rows.push({name,runs,rank})
 }
 return {rows,best:Math.max(...gain),candidates:gain.length}
}
