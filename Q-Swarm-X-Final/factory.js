'use strict';
const el=id=>document.getElementById(id);
const F=Factory;
let jobs, run, timer, station=0, trial=6, step=0, pendingDraw=0, closeUp=false;
const groupBit=(mask,j)=>(mask>>j)&1;
const words=mask=>F.initialJobs.map((_,i)=>groupBit(mask,i)).join('');
const fmt=n=>n.toFixed(2);
function options(labels,values,selected){
  return labels.map((l,i)=>'<option value="'+values[i]+'" '+(values[i]===selected?'selected':'')+'>'+l+'</option>').join('');
}
function init(){
  el('jobs').innerHTML=F.initialJobs.map((job,i)=>{
    const pre=[-1,...F.initialJobs.map((_,j)=>j).filter(j=>j!==i)];
    const label=k=>'aria-label="J'+(i+1)+' '+k+'"';
    return '<tr><td>J'+(i+1)+'<small>'+job.name+' · '+['High','Medium','High','Low'][i]+' demand</small></td><td><select '+label('station')+'>'+options(F.stations,[0,1,2],job.station)+'</select></td><td><input required type="number" min="1" max="99" '+label('duration')+' value="'+job.minutes+'"></td><td><input required type="number" min="0" max="999" '+label('deadline')+' value="'+job.due+'"></td><td><select '+label('predecessor')+'>'+options(pre.map(j=>j<0?'None':'J'+(j+1)),pre,job.after)+'</select></td></tr>';
  }).join('');
  el('weights').innerHTML=F.pairs.map(([a,b],i)=>'<label>J'+(a+1)+'–J'+(b+1)+' <input required type="number" min="0" max="99" value="'+F.initialWeights[i]+'"></label>').join('');
  trial=6;step=0;el('incident').value='-1';el('noise').value=12;el('rate').textContent='12%';solve();
}
function table(headers,rows){
  return '<table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
}
function solve(){
  if(!el('inputs').reportValidity())return;
  const nextJobs=[...el('jobs').rows].map((row,i)=>{
    const [machine,duration,due,after]=[...row.querySelectorAll('select,input')].map(x=>Number(x.value));
    return {...F.initialJobs[i],station:machine,minutes:duration,due,after};
  });
  const weights=[...el('weights').querySelectorAll('input')].map(x=>Number(x.value));
  stop();
  try{
    const closed=Number(el('incident').value);
    const result=F.solve(nextJobs,weights,Number(el('noise').value)/100,closed<0?null:{station:closed,start:4,end:8});
    run=result;jobs=nextJobs;
  }catch(e){el('status').textContent=e.message+' The floor shows the last valid run.';return;}
  el('status').textContent='Results updated.';
  const id=j=>'J'+(j+1);
  renderTrial();renderStep();
  el('groups').innerHTML=[0,1].map(g=>'<div><small>Group '+(g+1)+'</small><strong>'+(jobs.map((_,i)=>i).filter(i=>groupBit(run.selected.mask,i)===g).map(id).join(' · ')||'Empty')+'</strong></div>').join('');
  el('scores').innerHTML=[['Sampled cut',run.selected.cut],['Exact maximum',run.optimum.score]].map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('');
  el('choice').textContent='Selected '+words(run.selected.mask)+' in J1–J4 order. It had the highest cut among observed assignments. Its frequency was '+run.selected.count+' of 1,024 shots. The exact check evaluates all 16 assignments.';
  el('counts').innerHTML=table(['Assignment','Cut','Shots'],run.observed.map(x=>[words(x.mask),x.cut,x.count]));
  const plans=[['Input order',run.baseline],['Earliest due first',run.dueDate],['QAOA-guided',run.proposed]];
  el('comparison').innerHTML=table(['Dispatch rule','Finish (min)','Total lateness¹ (min)'],plans.map(([k,p])=>[k,p.finish,p.late]));
  el('explain').textContent='¹ Sum of minutes past each job’s deadline. The scheduler gives one group first choice among ready jobs, tries both group orders, and keeps the lower lateness, then the earlier finish.';
  el('reliability').innerHTML=table(['Readout mapping','Optimum hits','Mean cut','Mitigated mean'],[['Ideal',run.ideal],['Direct',run.direct],['Reversed',run.reverse]].map(([k,v])=>[k,(v.success*100).toFixed(1)+'%',fmt(v.mean),k==='Ideal'?'—':fmt(v.corrected)]));
  el('angles').textContent='12 classical search rounds · γ = '+fmt(run.angles.gamma)+' rad · β = '+fmt(run.angles.beta)+' rad. All three runs use identical angles and a common random seed.';
  el('time').value=0;renderPlan();
}
function drawGraph(mask){
  const ctx=el('graph').getContext('2d');
  const points=[[105,55],[555,55],[105,215],[555,215]];
  const groups=['#87d9c3','#9abced'];
  ctx.clearRect(0,0,660,270);
  ctx.font='600 20px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  for(const [a,b,w] of run.graph.edges){
    const [x,y]=points[a],[u,v]=points[b];
    const split=groupBit(mask,a)!==groupBit(mask,b);
    ctx.strokeStyle=split?'#779d96':'#e9a783';ctx.lineWidth=2+Math.min(w,12)/2;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
  }
  for(const [a,b,w] of run.graph.edges){
    const fraction=(a===0&&b===3)||(a===1&&b===2)?.36:.5;
    const x=points[a][0]*(1-fraction)+points[b][0]*fraction;
    const y=points[a][1]*(1-fraction)+points[b][1]*fraction;
    ctx.fillStyle='#13212a';ctx.fillRect(x-16,y-14,32,28);
    ctx.fillStyle='#edf3f3';ctx.fillText(String(w),x,y);
  }
  points.forEach(([x,y],i)=>{
    ctx.fillStyle=groups[groupBit(mask,i)];ctx.beginPath();ctx.arc(x,y,25,0,2*Math.PI);ctx.fill();
    ctx.fillStyle='#13212a';ctx.fillText('J'+(i+1),x,y);
  });
}
function current(){return run[el('plan').value];}
function stop(){cancelAnimationFrame(timer);timer=null;el('play').textContent='Play schedule';}
function renderPlan(){
  const p=current();el('time').max=p.finish;
  el('timeline').innerHTML=F.stations.map((s,i)=>'<div class="lane"><strong>'+s+'</strong><div class="track">'+(run.outage?.station===i && run.outage.start<p.finish?'<span class="stoppage" title="Maintenance · minutes 4–8" style="left:'+100*run.outage.start/p.finish+'%;width:'+100*(Math.min(run.outage.end,p.finish)-run.outage.start)/p.finish+'%"></span>':'')+p.slots.filter(t=>t.station===i).map(t=>'<span class="block g'+groupBit(el('plan').value==='trial'?trial:run.selected.mask,t.job)+'" style="left:'+100*t.start/p.finish+'%;width:'+100*(t.end-t.start)/p.finish+'%" title="J'+(t.job+1)+' · '+t.start+'–'+t.end+' min">J'+(t.job+1)+'</span>').join('')+'</div></div>').join('')+table(['Job','Machine','Start (min)','End (min)'],p.slots.map(s=>['J'+(s.job+1),F.stations[s.station],s.start,s.end]));
  draw();
}
function draw(){
  if(!run)return;
  const p=current(),t=Number(el('time').value);
  const active=F.stations.map((_,i)=>p.slots.find(job=>job.station===i&&job.start<=t&&t<job.end));
  const size=FactoryScene.draw(el('scene'),{yaw:+el('angle').value,pitch:+el('tilt').value,time:t,active,quality:el('quality').value,focus:closeUp?station:-1});
  const closed=run.outage && t>=run.outage.start && t<run.outage.end;
  el('stationName').textContent=F.stations[station];
  el('activity').textContent=closed && run.outage.station===station?'Maintenance · offline until minute '+run.outage.end:
    active[station]?'Running J'+(active[station].job+1)+' · '+jobs[active[station].job].name:'Idle at minute '+Math.floor(t);
  const utilisation=Math.round(100*p.busy[station]/p.finish);
  el('workload').textContent=p.busy[station]+' busy minutes · '+utilisation+'% utilisation';
  el('loadBar').style.width=utilisation+'%';
  el('minute').textContent=t.toFixed(1)+' / '+p.finish+' min';
  el('progress').textContent=p.slots.filter(j=>j.end<=t).length+' of '+jobs.length+' jobs complete';
  el('finishKpi').textContent=p.finish+' min';el('lateKpi').textContent=p.late+' min';
  el('cutKpi').textContent=run.selected.cut+' / '+run.graph.edges.reduce((n,e)=>n+e[2],0);
  el('geoKpi').textContent=size.triangles.toLocaleString()+' triangles';
  el('focus').setAttribute('aria-pressed',String(closeUp));
  el('orbit').setAttribute('aria-pressed',String(!closeUp && +el('tilt').value===28 && +el('angle').value===-26));
  el('overhead').setAttribute('aria-pressed',String(!closeUp && +el('tilt').value===90 && +el('angle').value===0));
  [...el('stationTabs').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===station)));
}
function refresh(){
  if(!pendingDraw)pendingDraw=requestAnimationFrame(()=>{pendingDraw=0;draw();});
}
function renderTrial(){
  run.trial=F.groupPlan(jobs,trial,run.outage);
  drawGraph(trial);
  const bits=words(trial);
  const edges=run.graph.edges.map(([a,b,w])=>{
    const cut=groupBit(trial,a)!==groupBit(trial,b);
    return {name:'J'+(a+1)+'–J'+(b+1),cut,weight:w,score:cut?w:0};
  });
  el('bits').innerHTML=Array.from(bits,(bit,i)=>'<button type="button" class="g'+bit+'" data-flip="'+i+'" aria-label="Flip J'+(i+1)+', currently group '+(+bit+1)+'"><small>J'+(i+1)+'</small><strong>'+bit+'</strong></button>').join('');
  el('groupSummary').textContent=[0,1].map(g=>'Group '+(g+1)+' · '+(jobs.map((_,i)=>i).filter(i=>groupBit(trial,i)===g).map(i=>'J'+(i+1)).join(', ')||'empty')).join('   /   ');
  el('equation').textContent=(edges.map(e=>e.score).join(' + ')||'0')+' = '+QAOALab.cut(run.graph,trial)+' cut weight';
  el('edgeBreakdown').innerHTML=table(['Connection','Weight','Groups','Counts'],edges.map(e=>[e.name,e.weight,e.cut?'Different':'Same',e.score]));
}
const stages=['Prepare','Encode cost','Mix','Measure','Update angles'];
function renderStep(){
  const q=run.selected;
  const messages=[
    'Each job is one qubit. Four Hadamard gates prepare 16 equally likely bitstrings. Read bits left to right as J1 through J4.',
    'The cost operation gives each assignment a phase set by its weighted cut. For your trial '+words(trial)+', the cut is '+QAOALab.cut(run.graph,trial)+'.',
    'An X rotation on each qubit mixes assignments. Interference changes their probabilities. The selected mixer angle β is '+fmt(run.angles.beta)+' radians.',
    'One measurement gives one assignment. Across 1,024 noisy shots, '+words(q.mask)+' appeared '+q.count+' times and scored '+q.cut+'.',
    'The classical optimiser tried angle pairs over 12 rounds. It retained the pair with the highest sampled mean cut. Each bar shows the winning sample mean for that round.'
  ];
  el('steps').innerHTML=stages.map((name,i)=>'<button type="button" data-stage="'+i+'" aria-pressed="'+(i===step)+'">'+name+'</button>').join('');
  el('stepInfo').textContent=messages[step];
  el('stepData').innerHTML=step===4?'<div class="trend">'+run.searchTrace.map(r=>'<i title="Round '+r.iteration+' · '+fmt(r.sampled)+'" style="height:'+100*r.sampled/Math.max(run.optimum.score,1)+'%"></i>').join('')+'</div>':'';
}
el('steps').onclick=e=>{const b=e.target.closest('[data-stage]');if(b){step=+b.dataset.stage;renderStep();}};
function updateTrial(){
  renderTrial();renderStep();
  if(el('plan').value==='trial'){stop();el('time').value=0;renderPlan();}
}
el('tryPlan').onclick=()=>{
  stop();el('plan').value='trial';el('time').value=0;renderPlan();
  el('scene').scrollIntoView({block:'center'});el('play').click();
};
el('bits').onclick=e=>{const b=e.target.closest('[data-flip]');if(b){const index=+b.dataset.flip;trial^=1<<index;updateTrial();el('bits').children[index].focus();}};
el('examples').onclick=e=>{const b=e.target.closest('[data-bits]');if(b){trial=parseInt([...b.dataset.bits].reverse().join(''),2);updateTrial();}};
F.stations.forEach((s,i)=>{const b=document.createElement('button');b.textContent=s;b.onclick=()=>{station=i;refresh();};el('stationTabs').append(b);});
function setCamera(yaw,pitch){
  el('angle').value=Math.round(((yaw+540)%360+360)%360-180);
  el('tilt').value=Math.round(Math.max(12,Math.min(90,pitch)));refresh();
}
el('focus').onclick=()=>{closeUp=!closeUp;refresh();};
el('orbit').onclick=()=>{closeUp=false;setCamera(-26,28);};
el('overhead').onclick=()=>{closeUp=false;setCamera(0,90);};
const scene=el('scene');let drag=null;
scene.onpointerdown=e=>{
  if(drag||e.button!==0)return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:+el('angle').value,pitch:+el('tilt').value,moved:false};
  scene.setPointerCapture(e.pointerId);
};
scene.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.hypot(dx,dy)>4)drag.moved=true;
  if(drag.moved)setCamera(drag.yaw+dx*.5,drag.pitch+dy*.35);
};
scene.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(!drag.moved){const id=FactoryScene.pick(scene,e.clientX,e.clientY);if(id>=0){station=id;refresh();}}
  drag=null;
};
scene.onpointercancel=scene.onlostpointercapture=()=>{drag=null;};
scene.onkeydown=e=>{
  const changes={ArrowLeft:[-8,0],ArrowRight:[8,0],ArrowUp:[0,6],ArrowDown:[0,-6]};
  if(e.key==='Home'){e.preventDefault();closeUp=false;setCamera(-26,28);}
  if(changes[e.key]){e.preventDefault();const [dx,dy]=changes[e.key];setCamera(+el('angle').value+dx,+el('tilt').value+dy);}
};
el('plan').onchange=()=>{stop();el('time').value=0;renderPlan();};
el('incident').onchange=()=>{if(!el('inputs').reportValidity()){el('incident').value=run.outage?.station??'-1';return;}solve();el('incident').value=run.outage?.station??'-1';};
el('play').onclick=()=>{
  if(timer){stop();return;}
  const start=+el('time').value>=current().finish?0:+el('time').value;
  const began=performance.now();let last=-Infinity;
  el('play').textContent='Pause';
  function advance(now){
    const t=Math.min(current().finish,start+(now-began)/750);
    if(now-last>=75 || t>=current().finish){el('time').value=t.toFixed(1);draw();last=now;}
    if(t>=current().finish)stop();else timer=requestAnimationFrame(advance);
  }
  timer=requestAnimationFrame(advance);
};
el('time').oninput=()=>{stop();refresh();};
el('angle').oninput=el('tilt').oninput=el('quality').onchange=refresh;
el('inputs').onsubmit=e=>{e.preventDefault();solve();};
el('inputs').oninput=()=>{el('rate').textContent=el('noise').value+'%';el('status').textContent='Inputs changed. Run optimisation to update the floor.';};
el('reset').onclick=init;
window.addEventListener('resize',refresh);
init();
