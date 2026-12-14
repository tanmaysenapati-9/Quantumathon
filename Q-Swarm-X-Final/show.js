const byId=id=>document.getElementById(id)
const outlines=[formationPresets.Circle.slice(),formationPresets.Star.slice()]
let pendingAction=null,runRevision=0,baseSecond=null
let plan=null,positions=[],channels=[],generation=0
const pointList=points=>points.map(p=>p.join(',')).join(' ')
function paintBoard(i) {
 byId('board'+i).closest('.card').querySelector('.comparison')?.replaceChildren()
 const points=outlines[i]
 byId('board'+i).innerHTML='<polygon points="'+pointList(points)+'" fill="#579cee20" stroke="#74c8ff" stroke-width="1.2"/>'+
 points.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r=".9" fill="#9edeff"/>').join('')
}
function cancelPlayback() {
 pendingAction=null;runRevision++;byId('operator').hidden=true
 generation++
 for(const channel of channels){channel.port1.close();channel.port2.close()}
 channels=[]
}
function renderStage(goals=[],ids=positions.map((_,i)=>i+1)) {
 byId('screen').innerHTML=goals.map(([x,y])=>'<circle cx="'+(x+5)+'" cy="'+(y+5)+'" r="1.5" fill="none" stroke="#f0bd61" stroke-width=".45"/>').join('')+
 positions.map(([x,y],i)=>'<circle cx="'+(x+5)+'" cy="'+(y+5)+'" r="1.05" fill="#78e7d6"><title>Drone ' +ids[i]+'</title></circle>').join('')
}
function invalidate(){
 cancelPlayback();baseSecond=null;byId('checks').replaceChildren();byId('noiseResults').replaceChildren();byId('noisePass').replaceChildren();byId('noise').disabled=true;plan=null;positions=[];renderStage()
 byId('message').textContent='Solve the edited formations to prepare playback.'
 byId('report').textContent='';byId('events').replaceChildren()
 for(const id of ['play','stop','export'])byId(id).disabled=true
}
function addPoint(i,x,y){
 if(![x,y].every(v=>Number.isFinite(v)&&v>=0&&v<=100))return
 if(byId('shape'+i).value!=='Draw')outlines[i]=[]
 byId('shape'+i).value='Draw'
 outlines[i].push([x,y]);invalidate();paintBoard(i)
}
for(const [i,title] of ['Opening formation','Next formation'].entries()){
 const card=document.createElement('article')
 card.className='card'
 card.innerHTML='<header><h2>'+title+'</h2><select id="shape'+i+'" aria-label="'+title+' outline"><option>Circle</option><option>Star</option><option>Heart</option><option>Draw</option></select></header>'+
 '<svg class="board" id="board'+i+'" viewBox="0 0 100 100" aria-label="'+title+' drawing area"></svg>'+
 '<p>Tap corners in order to draw a closed outline, or enter grid coordinates from 0 to 100.</p>'+
 '<div class="actions"><input type="number" aria-label="'+title+' X" placeholder="X" min="0" max="100"><input type="number" aria-label="'+title+' Y" placeholder="Y" min="0" max="100"><button>Add point</button><button>Undo</button><button>Clear</button></div>'
 byId('editors').append(card)
 installArtwork(card,i)
 const select=byId('shape'+i),board=byId('board'+i)
 select.value=i?'Star':'Circle'
 select.onchange=()=>{outlines[i]=(formationPresets[select.value]||[]).slice();invalidate();paintBoard(i)}
 board.onclick=event=>{
  const {x,y}=new DOMPoint(event.clientX,event.clientY).matrixTransform(board.getScreenCTM().inverse())
  addPoint(i,Math.round(x),Math.round(y))
 }
 const [add,undo,clear]=card.querySelectorAll('button')
 add.onclick=()=>{
  const inputs=Array.from(card.querySelectorAll('.actions input'))
  for(const input of inputs){input.required=true;if(!input.reportValidity())return}
  addPoint(i,...inputs.map(input=>input.valueAsNumber))
 }
 undo.onclick=()=>{select.value='Draw';outlines[i].pop();invalidate();paintBoard(i)}
 clear.onclick=()=>{select.value='Draw';outlines[i]=[];invalidate();paintBoard(i)}
 paintBoard(i)
}
function resetPlayback(){
 cancelPlayback();positions=plan.startingPositions;renderStage()
 byId('events').replaceChildren()
 byId('message').textContent='Assignments ready for both formations.'
 plan.cues[1]=baseSecond
 refreshChecks()
 byId('play').disabled=!plan.cues[0].passes
}
function solveShow(){
 invalidate()
 try {
  const limits={method:byId('solver').value,spacing:byId('spacing').valueAsNumber,speed:byId('speedLimit').valueAsNumber,deadline:byId('deadline').valueAsNumber}
  if(!byId('controls').checkValidity())throw Error('Check the fleet size and transition limits.')
  plan=advancedShow(outlines.map(points=>points.map(p=>p.slice())),byId('fleet').valueAsNumber,limits)
  baseSecond=plan.cues[1]
  byId('faultId').max=plan.count
  resetPlayback();byId('stop').disabled=false;byId('export').disabled=false
  if(!plan.cues[0].passes)byId('message').textContent='Opening cue held. Inspect its closest pair and timing below.'
 }catch(error){byId('message').textContent=error.message}
}
function logCue(text){
 const entry=document.createElement('div');entry.textContent=text;byId('events').append(entry)
 byId('events').scrollTop=byId('events').scrollHeight
}
function playShow(){
 if(!plan||!byId('faultId').reportValidity()||!Number.isInteger(byId('faultId').valueAsNumber))return
 resetPlayback()
 if(!plan.cues[0].passes)return
 const run=generation, chosen=byId('faultId').valueAsNumber, fault=byId('fault').value
 byId('play').disabled=true
 const agents=new Map()
 for(let id=1;id<=plan.count;id++){
  const channel=new MessageChannel();channels.push(channel)
  agents.set(id,channel)
  let assigned=-1,target=null
  channel.port2.onmessage=({data})=>{
   if(run!==generation)return
   if(data.type==='ASSIGN'){
    assigned=data.rev;target=data.target
    const reply=()=>{if(run===generation)channel.port2.postMessage({type:'READY',id,rev:data.rev,target:data.target})}
    if(data.fault==='delay')setTimeout(reply,3000)
    else if(data.fault!=='lost')reply()
   }else if(data.type==='GO'&&assigned===data.rev)channel.port2.postMessage({type:'STARTED',id,rev:assigned})
  }
 }
 function recover(){
  plan.cues[1]=recoverShow({...plan,cues:[plan.cues[0],baseSecond]},chosen)
  refreshChecks()
  logCue('Drone '+chosen+' removed. New assignments require fresh acknowledgements.')
 }
 function cue(index,retrying=false){
  if(run!==generation)return
  const rev=++runRevision
  pendingAction=null;byId('operator').hidden=true
  if(index===1&&fault==='drop'&&!retrying)recover()
  const work=plan.cues[index], assignments=work.assignments,ids=assignments.map(a=>a.drone)
  if(!work.passes){
   byId('message').textContent='Cue '+(index+1)+' held. No tested assignment meets both limits.'
   inspectCue(index);byId('play').disabled=false;return
  }
  const goals=assignments.map(a=>a.to),ready=new Set(),started=new Set()
  let held=false,released=false
  positions=assignments.map(a=>a.from);renderStage(goals)
  byId('message').textContent='Awaiting acknowledgements for cue '+(index+1)
  logCue('Cue '+(index+1)+' · revision '+rev+' · '+ids.length+' assignments')
  function hold(){
   if(rev!==runRevision||run!==generation||released)return
   held=true
   const missing=ids.filter(id=>!ready.has(id))
   byId('message').textContent='Cue held. Pending drone IDs: '+(missing.join(', ')||'none; retry to authorize')
   byId('operator').hidden=false;byId('fewer').disabled=index!==1||Boolean(work.recovery)
   pendingAction=action=>{
    if(action==='hold'){logCue('Operator keeps the cue on hold.');return}
    if(action==='fewer')recover()
    cue(index,true)
   }
  }
  setTimeout(()=>{if(ready.size!==ids.length)hold()},1200)
  for(const a of assignments){
   const id=a.drone,channel=agents.get(id)
   channel.port1.onmessage=({data})=>{
    if(run!==generation||rev!==runRevision||data.rev!==rev||data.id!==id)return
    if(data.type==='READY'&&data.target?.every((v,k)=>v===a.to[k])){
     ready.add(id)
     if(held){hold();return}
     if(ready.size===ids.length&&!released){
      released=true;logCue(ready.size+'/'+ids.length+' ready · GO')
      for(const active of ids)agents.get(active).port1.postMessage({type:'GO',rev})
     }
    }else if(data.type==='STARTED'&&released){
     started.add(id)
     if(started.size===ids.length)animate()
    }
   }
   channel.port1.postMessage({type:'ASSIGN',rev,target:a.to,fault:index===1&&!retrying&&id===chosen?fault:''})
  }
  function animate(){
   const start=performance.now()
   byId('message').textContent='Playing cue '+(index+1)+' · preview at 2× model speed'
   function frame(now){
    if(run!==generation||rev!==runRevision)return
    const f=Math.min(1,(now-start)/Math.max(1,work.duration*500))
    positions=assignments.map(a=>a.from.map((v,k)=>v+(a.to[k]-v)*f))
    renderStage(goals,ids)
    if(f<1){requestAnimationFrame(frame);return}
    logCue('Formation '+(index+1)+' reached · '+ids.length+' slots occupied')
    if(!index){byId('message').textContent='Holding opening formation.';setTimeout(()=>cue(1),800)}
    else{byId('message').textContent='Show complete.';cancelPlayback();byId('play').disabled=false}
   }
   requestAnimationFrame(frame)
  }
 }
 cue(0)
}
for(const [id,action] of [['retry','retry'],['hold','hold'],['fewer','fewer']])byId(id).onclick=()=>pendingAction?.(action)
for(const id of ['fleet','solver','spacing','speedLimit','deadline'])byId(id).oninput=invalidate
byId('controls').onsubmit=event=>{event.preventDefault();solveShow()}
byId('play').onclick=playShow;byId('stop').onclick=resetPlayback
byId('export').onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify(plan,null,2)],{type:'application/json'}))
 const link=document.createElement('a');link.href=url;link.download='drone-show-plan.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
const launch = new URLSearchParams(location.search)
for (const [i, key] of ['from', 'to'].entries()) {
 const name = launch.get(key)
 if (Object.hasOwn(formationPresets, name)) {
  byId('shape'+i).value = name
  outlines[i] = formationPresets[name].slice()
  paintBoard(i)
 }
}
const requestedCount = Number(launch.get('count'))
if (Number.isInteger(requestedCount) && requestedCount >= 4 && requestedCount <= 64) byId('fleet').value = requestedCount
solveShow()

byId('noise').onclick=showNoise
byId('noisePass').onchange=()=>byId('noiseResults').replaceChildren()
