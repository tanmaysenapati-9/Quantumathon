const el=id=>document.getElementById(id)
const icons={
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 chart:'M4 3v17h17 M9 15v-4 M14 15V5 M19 15V8',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 reset:'M3 4v6h6 M3 10a9 9 0 1 1 2 8',
 play:'M6 4l13 8-13 8z',pause:'M6 4h4v16H6z M14 4h4v16h-4z',
 warehouse:'M2 21V8l10-5 10 5v13H2z M6 21V11h12v10M6 14h12M6 17h12',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 6v6l4 2',
 expand:'M3 9V3h6M15 3h6v6 M3 15v6h6 M15 21h6v-6',
 settings:'M3 6h6m4 0h8M3 12h12m4 0h2M3 18h3m4 0h11M9 4h4v4H9zM15 10h4v4h-4zM6 16h4v4H6z',
 drone:'M6 6l12 12M6 18 18 6M9 6a3 3 0 1 1-3-3M15 6a3 3 0 1 0 3-3M9 18a3 3 0 1 0-3 3M15 18a3 3 0 1 1 3 3',
 bolt:'M14 2 4 14h7l-1 8 10-12h-7z',
 bot:'M4 8h16v12H4z M12 8V4 M10 4h4M9 13v2m6-2v2M2 12v4m20-4v4',
 check:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M8 12l3 3 5-6',
 route:'M8 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0h9a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h9a3 3 0 1 0 0-.1',
 cpu:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',close:'M5 5l14 14M5 19 19 5'
}
const icon=k=>'<svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="'+(['play','pause'].includes(k)?'currentColor':'none')+'"><path d="'+icons[k]+'"/></svg>'
document.querySelectorAll('[data-i]').forEach(e=>e.insertAdjacentHTML('afterbegin',icon(e.dataset.i)))
let air=0,n,units,targets,seconds,travel,playing,speed=1,results,method,finished,failed
const names=['Hybrid QAOA','Greedy nearest','Hungarian exact']
function choose(id,i){Array.from(el(id).children).forEach((b,j)=>{b.classList.toggle('chosen',i===j);b.setAttribute('aria-pressed',i===j)})}
Array.from(el('speeds').children).forEach((b,i)=>b.onclick=()=>{speed=parseFloat(b.textContent);choose('speeds',i)})
function scenario(i){air=i;choose('scenarios',i);resetRun()}
function expandMap(){el('map').classList.toggle('expanded')}
document.addEventListener('keydown',e=>{if(e.key==='Escape')el('map').classList.remove('expanded')})
function resetRun(){
 n=+el('count').value;method=el('method').selectedIndex
 playing=finished=failed=false;seconds=travel=0
 const [a,b]=layout(n,air)
 units=a.map((p,i)=>({p,i,route:[],off:false}))
 targets=b.map(p=>({p,hit:false}))
 el('showLink').hidden=!air
 el('scene').textContent=air?'Drone formation':'Warehouse floor'
 el('sceneIcon').innerHTML=icon(air?'drone':'warehouse')
 el('unit').textContent=air?'Drone':'Robot'
 el('shelf').style.display=air?'none':'flex'
 el('countText').textContent=n+(air?' drones':' robots')
 el('fail').disabled=false
 plan();initializeTraffic();ground();draw();statusUI()
}
function plan(){
 const fleet=units.filter(u=>!u.off), paths=fleet.map(u=>targets.map(t=>path(u.p,t.p,air)))
 const costs=paths.map(row=>row.map(lengthOf))
 results=names.map((_,i)=>solve(costs,i))
 const r=results[method]
 fleet.forEach((u,i)=>{u.job=targets[r.a[i]];u.route=paths[i][r.a[i]].slice(1)})
 el('runtime').innerHTML=ms(r.ms)+' <small>ms</small>'
 el('log').innerHTML='<strong class="blue">'+names[method]+'</strong> &nbsp; '+(method===0?r.bits+' simulated qubits · '+r.passes+' local circuits · '+r.accepted+' improvements accepted. ':'')+'Initial plan spans '+r.total.toFixed(1)+' m. '+(air?'Drones are forming an ellipse. ':'')+'Changing the scenario, fleet size or algorithm resets the run.'
}
function ms(v){return v<.01?'&lt;0.01':v.toFixed(2)}
function disrupt(){
 if (trafficRun) return requestTrafficFailure()
 const u=units.filter(x=>x.route.length).sort((a,b)=>b.route.length-a.route.length)[0]
 if(!u)return
 u.off=true;failed=true;el('fail').disabled=true
 const options=units.filter(x=>!x.off).map(x=>{
  const p=path(x.route.at(-1)||x.p,u.job.p,air)
  return {x,p,total:lengthOf([x.p,...x.route])+lengthOf(p)}
 }).sort((a,b)=>a.total-b.total)
 const {x,p}=options[0]
 if (x.job.hit) x.job = u.job
 else x.extra = u.job
 x.route.push(...p.slice(1))
 if(!x.route.length)u.job.hit=true
 el('log').textContent='Unit '+(u.i+1)+' offline. Unit '+(x.i+1)+' takes its target after its current route. Recovery uses the earliest projected finish time. Benchmarks retain the original plan.'
 draw()
}
function statusUI(){
 el('play').disabled=Boolean(trafficRun?.blocked)
 el('state').textContent=trafficRun?.blocked?'Held':finished?'Complete':playing?'Running':seconds?'Paused':'Ready'
 el('play').innerHTML=icon(playing?'pause':'play')+(finished?'Run again':playing?'Pause':seconds?'Resume':'Run simulation')
}
function toggleRun(){if(finished)resetRun();playing=!playing;statusUI()}
function step(dt){
 if (trafficRun) return advanceTraffic(dt)
 seconds+=dt
 for(const u of units)if(!u.off){
  let budget=dt*0.75
  while(u.route.length&&budget>0){
   const dest=u.route[0],d=dist(dest,u.p)
   travel+=Math.min(budget,d)
   if(d<=budget){
    budget-=d;u.p=u.route.shift()
    if(dist(u.job.p,u.p)<1e-7){u.job.hit=true;if(u.extra)u.job=u.extra}
   }else{u.p=u.p.map((x,i)=>x+(dest[i]-x)*budget/d);break}
  }
 }
 if(targets.every(t=>t.hit)){finished=true;playing=false;el('fail').disabled=true;statusUI()}
 draw()
}
let last=0
function frame(t){if(playing)step(Math.min(.1,(t-last)/1000)*speed);last=t;requestAnimationFrame(frame)}
const xy=([x,y])=>[30+x*30,15+y*30]
const group=(p,s)=>'<g transform="translate('+xy(p)+')">'+s+'</g>'
function ground(){
 let s='<defs><pattern id="grid" width="30" height="30" patternUnits="userSpaceOnUse" x="15"><path d="M30 0H0V30" fill="none" stroke="#20334c" stroke-width="1.2"/></pattern><pattern id="stripe" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="5" height="12" fill="#c69b4b"/></pattern><linearGradient id="steel" x2="0" y2="1"><stop stop-color="#425472"/><stop offset="1" stop-color="#273750"/></linearGradient><radialGradient id="glow"><stop stop-color="#308aff" stop-opacity=".6"/><stop offset="1" stop-color="#308aff" stop-opacity="0"/></radialGradient></defs><rect width="900" height="480" fill="#0b1425"/><rect width="900" height="480" fill="url(#grid)"/><rect x="23" y="17" width="854" height="446" rx="6" stroke="#405470" stroke-width="2" fill="none"/>'
 if(!air){
 for(const x of [27,795])for(const y of [20,454])s+='<rect x="'+x+'" y="'+y+'" width="78" height="6" fill="url(#stripe)" opacity=".74"/>'
 for(const [x,y] of racks){
  let rack='<rect x="-12" y="-11" width="84" height="117" rx="5" fill="#050b14"/><rect x="-12" y="-14" width="84" height="116" rx="5" fill="#1b293e" stroke="#526986" stroke-width="2"/>'
  for(let r=0;r<4;r++){
   for(let c=0;c<3;c++)rack+='<g transform="translate('+(c*26-8)+' '+(r*28-10)+')"><rect width="23" height="22" rx="2" fill="url(#steel)" stroke="#50617a"/><path d="M3 3h17M8 5h7" stroke="#637491"/></g>'
   rack+='<path d="M-10 '+(r*28+14)+'h80" stroke="#536884" stroke-width="2"/>'
  }
  s+=group([x,y],rack)
 }
 }else s+='<ellipse cx="450" cy="210" rx="270" ry="150" fill="none" stroke="#788db4" stroke-dasharray="4 6"/>'
 el('world').innerHTML=s+'<g id="moving"></g>'
}
function draw(){
 let s=''
 for(const u of units)if(!u.off&&u.route.length)s+='<polyline points="'+[u.p,...u.route].map(xy).join(' ')+'" fill="none" stroke="#52b2ff" stroke-width="2.5" stroke-linejoin="round" stroke-dasharray="7 6"/>'
 s+=trafficOverlay()
 for(const t of targets)if(!t.hit)s+=group(t.p,'<circle r="18" fill="#ffb33920" stroke="#ffbb4844"/><rect width="16" height="16" x="-8" y="-8" rx="2" fill="#ffb535" stroke="#ffe29a" stroke-width="2" transform="rotate(45)"/><circle r="3" fill="#97570d"/>')
 for(const u of units){
 const waiting = trafficRun && u.route.length && dist(u.cell,u.route[0])===0
 const color=waiting?'#d69e3f':u.off?'#ff505c':u.route.length?'#237df9':'#00b88e'
 s+=group(u.p,'<circle r="34" fill="url(#glow)"/><g fill="'+color+'" stroke="#a2daff" stroke-width="1.5">'+(air?'<path d="M-11 -11L11 11M-11 11L11 -11" stroke-width="5"/>'+[-11,11].flatMap(x=>[-11,11].map(y=>'<circle cx="'+x+'" cy="'+y+'" r="6"/>')).join('')+'<circle r="8"/>':'<rect x="-16" y="-10" width="32" height="22" rx="5" fill="#10284b" stroke="#4276b4"/><rect x="-12" y="-13" width="24" height="26" rx="6"/><rect x="-8" y="-8" width="16" height="10" rx="3" fill="#0b2b60" stroke="none"/><path d="M-5 -3h3m4 0h3M-5 8H5" stroke="white" stroke-width="2.4"/>')+'</g>'+(u.off?'<path d="M-12 -12l24 24m0-24-24 24" stroke="#ffb6b6" stroke-width="4"/>':''))
 }
 renderTrafficPanel()
 el('moving').innerHTML=s
 el('active').innerHTML=(n-Number(failed))+' <small>/ '+n+'</small>'
 el('done').innerHTML=targets.filter(t=>t.hit).length+' <small>/ '+n+'</small>'
 el('distance').innerHTML=travel.toFixed(1)+' <small>m</small>'
 el('timer').textContent=[Math.floor(seconds/60),Math.floor(seconds%60)].map(x=>String(x).padStart(2,'0')).join(':')
}
function show(title,html){el('modalTitle').textContent=title;el('content').innerHTML=html;el('modal').showModal()}
function bench(){
 show('Assignment benchmarks','<p>'+n+' '+(air?'drones':'robots')+' · original positions before any failure</p><table><tr><th>Algorithm</th><th>Distance</th><th>Solver time</th></tr>'+results.map((r,i)=>'<tr><td>'+names[i]+'</td><td>'+r.total.toFixed(1)+' m</td><td>'+ms(r.ms)+' ms</td></tr>').join('')+'</table><p>Hybrid distance is '+(100*(results[0].total/results[2].total-1)).toFixed(1)+'% above the exact minimum. All methods use the same route costs.</p><p>Single browser timings exclude pathfinding and can vary with timer precision. This simulation does not establish a quantum speedup.</p><br><button onclick="downloadCSV()">Export CSV</button>')
}
function guide(){
 show('How Q-Swarm X works','<h3>1 · Assign a fleet</h3><p>Each blue unit gets one gold target. Robots follow the shortest grid paths around racks. Drones fly straight to formation slots. Enable Reserve warehouse aisles to give each robot a timed route. Each slot allows one move or one wait. Robots reserve the destination cell and avoid head-on exchanges. Each conflict counts one robot pair in one slot. Finished robots keep their cells. Drones use independent paths.</p><h3>2 · Compare optimizers</h3><p>Greedy picks the nearest free target in unit order. Hungarian minimizes total distance exactly. Hybrid starts with greedy and tests small groups of swaps using the Quantum Approximate Optimization Algorithm (QAOA).</p><p>Each simulated qubit controls one swap. A classical computer simulates one layer, searches 15 angle pairs and keeps the most probable assignment only if it improves distance. No quantum hardware is used.</p><h3>3 · Test recovery</h3><p>Run the simulation and inject one failure. A red unit stops. A remaining unit takes over its job. With reservations enabled, the failure takes effect at a cell boundary. The fleet plans around the stopped robot. Green units have finished. Reset to try again.</p>')
}
function downloadCSV(){
 const rows=[['scenario','fleet','solver','initial_m','solver_ms','selected','elapsed_s','travelled_m','reached','failures'],...results.map((r,i)=>[air?'Drones':'Warehouse',n,names[i],r.total.toFixed(4),r.ms.toFixed(4),method===i,...(method===i?[seconds.toFixed(2),travel.toFixed(3),targets.filter(t=>t.hit).length,+failed]:['','','',''])])]
 rows[0].push('traffic_mode','initial_path_conflicts','scheduled_conflicts','robot_wait_slots','elapsed_slots','traffic_status')
 rows.slice(1).forEach((row,index)=>row.push(...(index===method && trafficRun ?
  ['reserved',trafficRun.originalConflicts,trafficRun.auditedConflicts??'',trafficRun.waits,trafficRun.tick,trafficRun.blocked?'held':finished?'complete':'scheduled'] :
  [index===method?'independent':'','','','','',''])))
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.map(r=>r.join(',')).join('\n')],{type:'text/csv'}));a.download='q-swarm-x.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
resetRun();requestAnimationFrame(frame)
