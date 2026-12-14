/* UI for the Q-Swarm X Academy Max-Cut lesson. All numbers come from learn-core.js. */
(function(){
'use strict';
const Q=window.QAOALab;
const $=id=>document.getElementById(id);
let graph=copyPreset('square'), partition=[0,0,1,1], linking=null, sampleNumber=0;
let optimizerResult=null, stage=0, playTimer=null, lastResult=null;
function copyPreset(key){const p=Q.presets[key];return {n:p.n,edges:p.edges.map(e=>e.slice()),points:p.points.map(x=>x.slice()),preset:key};}
function fmt(v,d=2){return Number(v).toFixed(d);}
function safe(v){return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function graphScore(){return graph.edges.reduce((s,[a,b])=>s+(partition[a]!==partition[b]?1:0),0);}
function clearOptimizer(){optimizerResult=null;$('applyOptimizer').disabled=true;$('optimizerStatus').textContent='Press Run to compare shot-based angle search with the exact classical Max-Cut optimum.';$('benchmarkSampled').textContent='Not run';drawConvergence([]);}
function graphChanged(){Q.checkGraph(graph);clearOptimizer();renderGraph();updateQuantum();}
function renderGraph(){
 const exact=Q.exact(graph),cut=graphScore(),total=graph.edges.length;
 const edgeHtml=graph.edges.map(([a,b])=>{
  const pa=graph.points[a],pb=graph.points[b],isCut=partition[a]!==partition[b];
  return `<line x1="${pa[0]}" y1="${pa[1]}" x2="${pb[0]}" y2="${pb[1]}" class="graph-edge ${isCut?'cut':''}"/>`;
 }).join('');
 const pointHtml=graph.points.map(([x,y],i)=>`<g data-node="${i}" role="button" tabindex="0" aria-label="Node ${i+1}, group ${partition[i]?'B':'A'}. Press Enter to switch group."><circle class="graph-node ${linking===i?'selected':''}" cx="${x}" cy="${y}" r="23" fill="${partition[i]?'#e7974b':'#8e73e8'}"/><text class="graph-text" text-anchor="middle" x="${x}" y="${y+5}">${i+1}</text></g>`).join('');
 $('graph').innerHTML=`<g>${edgeHtml}</g><g>${pointHtml}</g>`;
 $('cutScore').textContent=cut;
 $('yourCut').textContent=`${cut} / ${total}`;
 $('exactCut').textContent=`${exact.score} / ${total}`;
 $('cutExplain').textContent=cut===exact.score?'You found an optimal cut for this small graph. There may be other equally good partitions.':`${total-cut} edge${total-cut===1?' is':'s are'} within the same group. Try switching a node to cut more.`;
 $('ring').style.background=`conic-gradient(#63dfa9 ${total?100*cut/total:100}%,#273956 0)`;
 document.querySelectorAll('[data-preset]').forEach(b=>b.classList.toggle('active',b.dataset.preset===graph.preset));
}
function clickNode(i,shift){
 if(shift){
   if(linking===null){linking=i;renderGraph();return;}
   if(linking===i){linking=null;renderGraph();return;}
   const a=Math.min(linking,i),b=Math.max(linking,i),idx=graph.edges.findIndex(e=>Math.min(...e)===a&&Math.max(...e)===b);
   if(idx>=0) graph.edges.splice(idx,1);else graph.edges.push([a,b]);
   graph.preset='custom';linking=null;graphChanged();return;
 }
 partition[i]=1-partition[i];linking=null;renderGraph();
}
const graphEl=$('graph');
graphEl.addEventListener('click',e=>{const node=e.target.closest('[data-node]');if(node)clickNode(+node.dataset.node,e.shiftKey);});
graphEl.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.dataset.node!==undefined){e.preventDefault();clickNode(+e.target.dataset.node,e.shiftKey);}});
graphEl.addEventListener('dblclick',e=>{
 if(e.target.closest('[data-node]'))return;
 if(graph.n>=5){$('cutExplain').textContent='Five nodes is the limit for this instant browser tutorial. Select a different preset to reset.';return;}
 const point=graphEl.createSVGPoint();point.x=e.clientX;point.y=e.clientY;
 const screenMatrix=graphEl.getScreenCTM();if(!screenMatrix)return;
 const local=point.matrixTransform(screenMatrix.inverse());
 graph.points.push([Math.max(35,Math.min(455,local.x)),Math.max(35,Math.min(275,local.y))]);graph.n++;partition.push(0);graph.preset='custom';graphChanged();
});
document.querySelectorAll('[data-preset]').forEach(b=>b.addEventListener('click',()=>{graph=copyPreset(b.dataset.preset);partition=Array.from({length:graph.n},(_,i)=>i>=Math.ceil(graph.n/2)?1:0);linking=null;graphChanged();}));
$('revealCut').addEventListener('click',()=>{const optimum=Q.exact(graph).assignments[0];partition=Array.from({length:graph.n},(_,i)=>(optimum>>i)&1);linking=null;renderGraph();});
function values(){return {gamma:+$('gamma').value,beta:+$('beta').value,layers:+$('depth').value,shots:+$('shots').value,readoutError:+$('noise').value/100};}
function updateQuantum(){
 const {gamma,beta,layers,shots,readoutError}=values();
 $('gammaValue').textContent=`${fmt(gamma)} rad`;$('betaValue').textContent=`${fmt(beta)} rad`;
 $('depthValue').textContent=layers;$('noiseValue').textContent=`${Math.round(readoutError*100)}%`;
 const s=Q.state(graph,layers,gamma,beta),m=Q.sample(graph,s.probabilities,shots,readoutError,3321+sampleNumber);
 lastResult={state:s,measurement:m};
 $('expectedScore').textContent=fmt(s.expectation,3);
 $('measuredScore').textContent=fmt(m.mean,3);
 $('successScore').textContent=`${fmt(s.success*100,1)}%`;
 $('benchmarkExact').textContent=String(s.optimum);$('benchmarkQaoa').textContent=fmt(s.expectation,3);
 renderDistribution(s.probabilities,m.frequency);
 renderCircuit(layers,gamma,beta);renderStage();
}
function renderDistribution(ideal,measured){
 $('distribution').innerHTML=ideal.map((p,i)=>{
  const m=measured[i],bits=Q.bitstring(i,graph.n),best=Q.cut(graph,i)===Q.exact(graph).score;
  return `<div class="distribution-row" title="${bits}: cuts ${Q.cut(graph,i)} edges${best?' (optimal)':''}"><code>${bits}${best?'★':''}</code><div class="twin"><div class="bar-track"><div class="bar-fill" style="width:${(p*100).toFixed(3)}%"></div></div><div class="bar-track"><div class="bar-fill measure" style="width:${(m*100).toFixed(3)}%"></div></div></div><span class="pct">${fmt(p*100,1)}%</span></div>`;
 }).join('');
}
function renderCircuit(p,gamma,beta){
 const n=graph.n,edgeCount=graph.edges.length,width=Math.max(520,135+p*(edgeCount*60+90)+65);
 const height=55+n*43;
 const wires=Array.from({length:n},(_,i)=>{const y=42+i*43;return `<line x1="38" x2="${width-27}" y1="${y}" y2="${y}" stroke="#587091" stroke-width="2"/><text x="8" y="${y+4}" font-family="monospace" font-size="12" fill="#dae6fb">q${i}</text><rect x="53" y="${y-13}" width="30" height="26" rx="5" fill="#344c91"/><text x="68" y="${y+5}" font-family="monospace" text-anchor="middle" font-size="14" fill="white">H</text>`;}).join('');
 let gates='',x=115;
 for(let layer=0;layer<p;layer++){
  for(const [a,b] of graph.edges){const ya=42+a*43,yb=42+b*43;
   gates+=`<line x1="${x+20}" x2="${x+20}" y1="${ya}" y2="${yb}" stroke="#a78bfa" stroke-width="3"/><circle cx="${x+20}" cy="${ya}" r="8" fill="#a78bfa"/><circle cx="${x+20}" cy="${yb}" r="8" fill="#a78bfa"/><text x="${x+20}" y="${Math.min(ya,yb)-17}" text-anchor="middle" fill="#c7b7ff" font-family="monospace" font-size="11">ZZ</text>`;
   x+=60;
  }
  for(let i=0;i<n;i++){const y=42+i*43;gates+=`<rect x="${x}" y="${y-13}" width="55" height="26" rx="4" fill="#237d87"/><text x="${x+27}" y="${y+5}" text-anchor="middle" font-size="12" fill="white">RX</text>`;}
  gates+=`<text x="${x+25}" y="${height-7}" text-anchor="middle" font-size="10" fill="#b5c8e7">p${layer+1}</text>`;x+=85;
 }
 for(let i=0;i<n;i++){const y=42+i*43;gates+=`<rect x="${x}" y="${y-13}" width="28" height="26" rx="4" fill="#39435e"/><text x="${x+14}" y="${y+5}" text-anchor="middle" font-size="12" fill="white">M</text>`;}
 const svg=$('quantumCircuit');svg.setAttribute('viewBox',`0 0 ${width} ${height}`);svg.setAttribute('width',width);svg.setAttribute('height',height);
 svg.innerHTML=`${wires}${gates}`;
 svg.setAttribute('aria-label',`${n}-qubit QAOA circuit with ${p} layers, ${edgeCount} ZZ gates per layer, cost angle ${fmt(gamma)}, mixer angle ${fmt(beta)}. RX angle is twice beta.`);
}
for(const id of ['gamma','beta','depth','noise','shots'])$(id).addEventListener('input',()=>{clearOptimizer();updateQuantum();});
$('resample').addEventListener('click',()=>{sampleNumber++;updateQuantum();});
$('resetAngles').addEventListener('click',()=>{$('gamma').value=.7;$('beta').value=.35;$('depth').value=1;$('noise').value=0;$('shots').value=512;sampleNumber=0;clearOptimizer();updateQuantum();});
const stages=[
 ['01','Prepare |+⟩ states','QPU simulation: start each qubit in |0⟩, apply H gates, and obtain an equal-amplitude superposition of every graph partition. These amplitudes are not classical coin flips.'],
 ['02','Encode the Max-Cut cost','QPU simulation: the phase operator U_C(γ) = exp(−iγC) changes each computational basis amplitude according to its cut score. Phase differences matter after mixing.'],
 ['03','Mix amplitudes','QPU simulation: apply U_B(β) = exp(−iβΣX). These X rotations interfere amplitudes across candidate bitstrings. Repeated cost and mixer layers define circuit depth p.'],
 ['04','Measure and aggregate','QPU simulation produces bitstrings with Born-rule probabilities. The CPU aggregates finite-shot counts to estimate expected cut value. Readout bit-flip error can distort observed results.'],
 ['05','Classical feedback','CPU: compare measured objective values and propose new γ and β. The revised parameters are sent to the next circuit execution; repeat until the stopping criterion is reached.']
];
function renderStage(){
 $('loopSteps').innerHTML=stages.map((s,i)=>`<button class="loop-step ${i===stage?'selected':''}" data-stage="${i}" aria-pressed="${i===stage}"><strong>${s[0]}</strong><span>${safe(s[1].split(' |')[0])}</span></button>`).join('');
 $('loopIcon').textContent=stages[stage][0];$('loopTitle').textContent=stages[stage][1];$('loopDescription').textContent=stages[stage][2];
}
$('loopSteps').addEventListener('click',e=>{const b=e.target.closest('[data-stage]');if(b){stage=+b.dataset.stage;renderStage();}});
$('previousStep').addEventListener('click',()=>{stage=(stage+4)%5;renderStage();});
$('nextStep').addEventListener('click',()=>{stage=(stage+1)%5;renderStage();});
$('autoStep').addEventListener('click',()=>{
 if(playTimer){clearInterval(playTimer);playTimer=null;$('autoStep').textContent='▶ Play explanation';return;}
 $('autoStep').textContent='■ Pause explanation';playTimer=setInterval(()=>{stage=(stage+1)%5;renderStage();},2000);
});
function drawConvergence(trace){
 const svg=$('convergence'),width=610,height=230,l=48,r=17,t=24,b=35,maxY=Math.max(1,graph.edges.length),maxX=Math.max(1,trace.length-1);
 const px=i=>l+i/maxX*(width-l-r),py=v=>height-b-Math.min(maxY,Math.max(0,v))/maxY*(height-b-t);
 let html='';
 for(let i=0;i<=4;i++){let v=maxY*i/4,y=py(v);html+=`<line x1="${l}" y1="${y}" x2="${width-r}" y2="${y}" stroke="#2b3c56"/><text x="${l-8}" y="${y+4}" text-anchor="end" fill="#9bb0cb" font-size="11">${fmt(v,1)}</text>`;}
 html+=`<line x1="${l}" x2="${width-r}" y1="${py(Q.exact(graph).score)}" y2="${py(Q.exact(graph).score)}" stroke="#63dfa9" stroke-dasharray="6 4" stroke-width="2"/>`;
 if(trace.length){
  const line=(key,color)=>`<polyline fill="none" stroke="${color}" stroke-width="2.4" points="${trace.map((x,i)=>`${px(i)},${py(x[key])}`).join(' ')}"/>`;
  html+=line('expected','#a78bfa')+line('sampled','#67e8f9');
  for(let i=0;i<trace.length;i++)if(i%4===0||i===trace.length-1){html+=`<text x="${px(i)}" y="${height-12}" text-anchor="middle" font-size="11" fill="#9bb0cb">${i+1}</text>`;}
 }else html+=`<text x="${width/2}" y="${height/2}" text-anchor="middle" font-size="14" fill="#acbdd2">Run the optimizer to display measured convergence</text>`;
 html+=`<text x="${width/2}" y="${height-2}" font-size="11" text-anchor="middle" fill="#8ca1ba">Iteration</text>`;
 svg.innerHTML=html;
}
$('runOptimizer').addEventListener('click',()=>{
 try{
  const v=values();$('runOptimizer').disabled=true;$('runOptimizer').textContent='Running local optimizer…';
  // Delay computation a frame so the running state is painted.
  requestAnimationFrame(()=>setTimeout(()=>{
   try{
    optimizerResult=Q.optimize(graph,{layers:v.layers,shots:v.shots,readoutError:v.readoutError,gamma:v.gamma,beta:v.beta,iterations:22,seed:41+sampleNumber});
    drawConvergence(optimizerResult.trace);
    const final=optimizerResult.trace.at(-1);
    $('optimizerStatus').textContent=`22 classical search iterations, ${v.shots} simulated shots per circuit evaluation. Purple: ideal expectation; cyan: sampled mean; green: exact classical optimum. Last angles γ=${fmt(final.gamma)}, β=${fmt(final.beta)}. Sampling may fluctuate.`;
    $('benchmarkSampled').textContent=`${fmt(Math.max(...optimizerResult.trace.map(t=>t.sampled)),3)}`;
    $('applyOptimizer').disabled=false;
   }catch(e){$('optimizerStatus').textContent='Optimizer could not run: '+e.message;}
   finally{$('runOptimizer').disabled=false;$('runOptimizer').textContent='▶ Run classical angle search';}
  },5));
 }catch(e){$('optimizerStatus').textContent=e.message;$('runOptimizer').disabled=false;}
});
$('applyOptimizer').addEventListener('click',()=>{
 if(!optimizerResult)return;
 $('gamma').value=optimizerResult.best.gamma;$('beta').value=optimizerResult.best.beta;
 updateQuantum();
 $('optimizerStatus').textContent+=' Best sampled angles applied to the controls.';
});
$('answers').addEventListener('click',e=>{
 const target=e.target.closest('[data-answer]');if(!target)return;
 document.querySelectorAll('#answers button').forEach(b=>b.classList.remove('correct','wrong'));
 if(target.dataset.answer==='1'){$('quizResult').textContent='Correct! The QPU executes the revised parameterized circuit, and the CPU uses fresh measurements to guide the next update.';target.classList.add('correct');}
 else{$('quizResult').textContent='Try again. Quantum states cannot be cloned, and QAOA does not guarantee the global optimum. The next step is another circuit execution.';target.classList.add('wrong');}
});
renderGraph();drawConvergence([]);updateQuantum();
})();
