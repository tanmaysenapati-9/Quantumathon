function installArtwork(card,index){
 const detail=document.createElement('details')
 detail.innerHTML='<summary>Import artwork and compare fleet sizes</summary><p>Choose one dark filled silhouette on white or transparent pixels.</p><div class="art-controls"><input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Upload silhouette"><label>Error tolerance <input type="number" min="0" step=".1" value="2"></label><button type="button">Compare 16 / 24 / 48</button></div><div class="comparison" role="status"></div>'
 card.append(detail)
 const [file,tolerance]=detail.querySelectorAll('input'),result=detail.querySelector('.comparison')
 function compare(){
  result.replaceChildren()
  if(!Number.isFinite(tolerance.valueAsNumber)||tolerance.valueAsNumber<0){result.textContent='Enter a nonnegative tolerance in grid units.';return}
  try{
   let smallest=null
   for(const count of [16,24,48]){
    const error=outlineError(outlines[index],count),points=sampleOutline(outlines[index],count)
    if(error<=tolerance.valueAsNumber && smallest===null)smallest=count
    const row=document.createElement('p')
    row.innerHTML='<svg width="62" height="62" viewBox="0 0 100 100" aria-hidden="true"><polygon points="'+pointList(outlines[index])+'" fill="none" stroke="#718596"/>'+points.map(p=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="2" fill="#87dfcd"/>').join('')+'</svg> '+count+' drones · outline error '+error.toFixed(2)
    result.append(row)
   }
   result.append('Smallest tested fleet within tolerance: '+(smallest??'none')+'. Error measures sampled outline deviation from the connected slots.')
  }catch(error){result.textContent=error.message}
 }
 let request=0
 file.onchange=async()=>{
  const token=++request
  try{
   if(!file.files[0])return
   const shape=await readArtwork(file.files[0])
   if(token!==request)return
   outlines[index]=shape;byId('shape'+index).value='Draw';invalidate();paintBoard(index);compare()
  }catch(error){if(token===request)result.textContent=error.message}
 }
 detail.querySelector('button').onclick=compare
 tolerance.oninput=()=>result.replaceChildren()
}
function inspectCue(i){
 const cue=plan.cues[i],t=cue.closest.fraction
 positions=cue.assignments.map(a=>a.from.map((x,k)=>x+(a.to[k]-x)*t))
 renderStage(cue.assignments.map(a=>a.to),cue.assignments.map(a=>a.drone))
 for(const id of cue.closest.pair){
  const [x,y]=positions[cue.assignments.findIndex(a=>a.drone===id)]
  byId('screen').insertAdjacentHTML('beforeend','<circle cx="'+(x+5)+'" cy="'+(y+5)+'" r="2.4" fill="none" stroke="#ff987a" stroke-width=".6"/><text x="'+(x+7)+'" y="'+(y+4)+'" fill="#ffcead" font-size="3">'+id+'</text>')
 }
}
function refreshChecks(){
 const section=byId('checks')
 section.replaceChildren()
 for(const [i,cue] of plan.cues.entries()){
  const block=document.createElement('div'),pair=cue.closest.pair.join(' and ')
  const f=n=>n.toFixed(2)
  block.innerHTML='<h3>Cue '+(i+1)+' · '+(cue.passes?'Pass':'Hold')+'</h3><p>'+cue.repair+' · closest drones '+pair+' at '+f(cue.closest.time)+' s · spacing '+f(cue.closest.distance)+' / minimum '+plan.limits.spacing+' · time '+f(cue.duration)+' / deadline '+plan.limits.deadline+' s.</p>'+
   '<table><thead><tr><th>Assignment</th><th>Total travel</th><th>Longest trip</th><th>Time (s)</th><th>Limits</th></tr></thead><tbody>'+
   [...cue.comparison,cue].map((m,j)=>'<tr><td>'+['Minimum total','Shortest longest','Selected plan'][j]+'</td><td>'+f(m.distance)+'</td><td>'+f(m.longest)+'</td><td>'+f(m.duration)+'</td><td>'+(m.passes?'Pass':'Hold')+'</td></tr>').join('')+'</tbody></table>'
  const inspect=document.createElement('button')
  inspect.textContent='Inspect closest pair · cue '+(i+1)
  inspect.onclick=()=>{cancelPlayback();byId('play').disabled=!plan.cues[0].passes;inspectCue(i);byId('message').textContent='Inspecting cue '+(i+1)+' at '+f(cue.closest.time)+' s. Play restarts the show.'}
  block.append(inspect);section.append(block)
  if(cue.recovery){
   const r=cue.recovery,summary=document.createElement('p')
   summary.className='outcome'
   summary.textContent='Drone '+r.missing+' removed · '+cue.assignments.length+' remaining. Largest gap along outline: '+f(r.beforeGap)+' → '+f(r.afterGap)+' units. Total travel: '+f(r.before)+' → '+f(cue.distance)+' units.'
   block.append(summary)
  }
 }
 byId('report').textContent=plan.cues.map((c,i)=>'Cue '+(i+1)+' · '+c.distance.toFixed(1)+' grid units · '+(c.passes?'within limits':'held')).join(' | ')
 const passSelect=byId('noisePass')
 passSelect.replaceChildren()
 for(const [i,p] of plan.cues[1].trace.entries())if(!p.skipped)passSelect.add(new Option('Pass '+(i+1)+' · '+p.bits+' qubits',i))
 byId('noise').disabled=!passSelect.options.length
 byId('noiseResults').replaceChildren()
}
function showNoise(){
 const trial=noiseExperiment(plan.cues[1],plan.limits,Number(byId('noisePass').value))
 if(!trial)return
 const pass=plan.cues[1].trace[Number(byId('noisePass').value)]
 const mappings=Array.from({length:pass.bits},(_,bit)=>'<tr><td>q'+bit+'</td><td>p'+bit+'</td><td>p'+(pass.bits-1-bit)+'</td></tr>').join('')
 const result=byId('noiseResults')
 result.innerHTML='<p>Both circuits prepare equal amplitudes, encode the same route costs (γ = '+pass.gamma+'), then apply an X mixer (β = '+pass.beta+'). Readout is decoded to the original swap order.</p><table><tr><th>Logical swap</th><th>Direct circuit</th><th>Reversed circuit</th></tr>'+mappings+'</table><p>Direct and reversed physical-qubit order reproduce the same ideal logical probabilities. Each simulated mixer has a bit-flip error. Independent readout flips are strongest on physical qubit 0 in asymmetric settings.</p><table><thead><tr><th>Profile</th><th>Direct useful / 400</th><th>Reversed useful / 400</th><th>Mean units saved (direct / reversed)</th><th>Recommendation</th></tr></thead><tbody>'+trial.rows.map(r=>'<tr><td>'+r.name+'</td><td>'+r.runs[0].hits+'</td><td>'+r.runs[1].hits+'</td><td>'+r.runs.map(v=>v.saved.toFixed(2)).join(' / ')+'</td><td>'+r.rank+'</td></tr>').join('')+'</tbody></table><p>Classical exhaustive search over the same '+trial.candidates+' patterns found a best feasible distance saving of '+trial.best.toFixed(2)+' units. A useful sample shortens the incoming hybrid pass and meets both cue limits. Rejected samples save zero. Ties use a conservative sampling margin of 6.93 percentage points.</p><p>Readout profiles use 2%, 8%, or 20% on qubit 0, and 15% of that rate on the other qubits. Gate flip rates equal one quarter of the profile rate. The uniform control uses 8% readout on every qubit. These are illustrative probabilities.</p>'
}
