// The viewer follows the trace captured while the current layout was planned.
const circuitStages = ['Prepare', 'Encode cost', 'Mix', 'Read decision']
let circuitPass = 0
let circuitStage = 0
let inspectedMask = 0
const bitString = (mask, bits) => mask.toString(2).padStart(bits, '0')
const metres = value => value.toFixed(1) + ' m'
const percent = value => (value * 100).toFixed(1) + '%'

function openCircuit() {
 const trace = results[0].trace
 const firstImprovement = trace.findIndex(pass => pass.accepted)
 circuitPass = firstImprovement >= 0 ? firstImprovement : 0
 el('passChoice').innerHTML = trace.map((pass, index) =>
  '<option value="' + index + '">' + (index + 1) + ' of ' + trace.length +
  (pass.accepted ? ' · accepted' : '') + '</option>').join('')
 el('passChoice').value = circuitPass
 el('circuitContext').textContent = (air ? 'Drone formation' : 'Warehouse') + ' · ' + n +
  ' units · ' + (method === 0 ? 'Hybrid QAOA initial plan' : 'Hybrid QAOA benchmark for this initial layout')
 selectCircuitPass(circuitPass)
 el('circuitDialog').showModal()
}

function selectCircuitPass(index) {
 circuitPass = Number(index)
 circuitStage = 0
 inspectedMask = results[0].trace[circuitPass].mode
 renderCircuit()
}
el('passChoice').addEventListener('change', event => selectCircuitPass(event.target.value))

function gateDiagram(pass) {
 const height = 30 + pass.bits * 40
 const gate = (x, y, width, h, label, stage) => {
  const chosen = circuitStage === stage
  return '<rect x="'+x+'" y="'+y+'" width="'+width+'" height="'+h+
   '" rx="5" fill="'+(chosen ? '#234d82' : '#19283e')+'" stroke="'+(chosen ? '#83b8ff' : '#496281')+
   '"/><text x="'+(x+width/2)+'" y="'+(y+h/2+5)+'" text-anchor="middle">'+label+'</text>'
 }
 let drawing = ''
 for (let bit = 0; bit < pass.bits; bit++) {
  const y = 24 + bit * 40
  drawing += '<text x="12" y="'+(y+5)+'">q'+bit+'</text><line x1="47" x2="545" y1="'+y+
   '" y2="'+y+'" stroke="#6986a8"/>'+gate(69,y-14,48,28,'H',0)+gate(330,y-14,74,28,'Rx(2β)',2)
 }
 drawing += gate(166,10,115,28+(pass.bits-1)*40,'Ucost(γ)',1)
 drawing += gate(449,10,87,28+(pass.bits-1)*40,'Decode',3)
 return '<svg viewBox="0 0 556 '+height+'" role="img" aria-label="Depth-one circuit with Hadamard gates, a joint cost phase, X rotations, and classical decoding">'+drawing+'</svg>'
}

function stageExplanation(pass) {
 const count = pass.costs.length
 return [
  'A Hadamard gate on each qubit gives all '+count+' swap patterns an equal chance. Each 1 in a pattern switches the targets of two units.',
  'The joint cost gate rotates each pattern’s phase according to the distance its fleet would travel. The probabilities stay equal at this step.',
  'The X rotations combine amplitudes. Interference changes the probability of each swap pattern. The solver chose γ = '+pass.gamma+' and β = '+pass.beta+' radians from 15 angle pairs.',
  'The solver decodes the most probable pattern, '+bitString(pass.mode, pass.bits)+', and keeps its assignment only when it shortens the fleet’s plan.'
 ][circuitStage]
}

function swapText(pass) {
 const steps = []
 for (let bit = 0; bit < pass.bits; bit++) {
  if ((inspectedMask & (1 << bit)) === 0) continue
  const left = (pass.shift + bit) % n
  const right = (left + 1) % n
  steps.push('units ' + (left + 1) + ' and ' + (right + 1))
 }
 return steps.length ? 'Swap targets in order for '+steps.join(', then ')+'.' : 'All units keep their current targets.'
}

function renderStateDetail(pass) {
 const mixed = circuitStage >= 2
 const probability = mixed ? pass.probabilities[inspectedMask] : 1 / pass.costs.length
 const low = Math.min(...pass.costs)
 const phase = -pass.gamma*(pass.costs[inspectedMask]-low)/(Math.max(...pass.costs)-low)
 const rows = [['Fleet distance',metres(pass.costs[inspectedMask])],['Probability',percent(probability)]]
 if (circuitStage === 1) rows.push(['Cost phase', phase.toFixed(2)+' rad'])
 return '<h3>Pattern '+bitString(inspectedMask,pass.bits)+'</h3><dl>'+
  rows.map(([label,value])=>'<dt>'+label+'</dt><dd>'+value+'</dd>').join('')+
  '</dl><p class="swap-info">'+swapText(pass)+'</p><p class="swap-info">The rightmost bit is q0. Swaps run from q0 upward.</p>'
}

function renderCircuit() {
 const pass = results[0].trace[circuitPass]
 const view = el('circuitView')
 view.style.display = 'grid'
 view.style.gap = '14px'
 if (pass.skipped) {
  view.innerHTML = '<div class="trace-decision">Every candidate covers '+metres(pass.costs[0])+'. The planner keeps the current assignment and skips the circuit for this pass.</div>'
  return
 }
 const stageControls = circuitStages.map((name,index) =>
  '<button data-stage="'+index+'" aria-pressed="'+(index===circuitStage)+'">'+name+'</button>').join('')
 const patterns = pass.costs.map((distance,mask) => {
  const probability = circuitStage >= 2 ? pass.probabilities[mask] : 1 / pass.costs.length
  return '<button data-mask="'+mask+'" aria-pressed="'+(mask===inspectedMask)+'" class="'+
   (circuitStage===3 && mask===pass.mode ? 'winner' : '')+'"><strong>'+bitString(mask,pass.bits)+
   '</strong><small>'+percent(probability)+'</small><i style="width:'+probability*100+'%"></i></button>'
 }).join('')
 const decision = pass.accepted ?
  'Accepted this pass. Fleet distance fell from '+metres(pass.costs[0])+' to '+metres(pass.costs[pass.mode])+'.' :
  'Kept the incoming plan at '+metres(pass.costs[0])+'. The proposed pattern covered '+metres(pass.costs[pass.mode])+'.'
 view.innerHTML = '<div class="circuit-graph">'+gateDiagram(pass)+'</div>'+
  '<div class="stage-row" role="group" aria-label="Circuit stage">'+stageControls+'</div>'+
  '<p class="stage-copy" aria-live="polite">'+stageExplanation(pass)+'</p>'+
  '<div class="circuit-columns"><section><h3>Swap pattern probabilities</h3><div class="state-chart">'+
  patterns+'</div></section><section class="circuit-detail">'+renderStateDetail(pass)+'</section></div>'+
  (circuitStage===3 ? '<div class="trace-decision '+(pass.accepted?'accepted':'')+'">'+decision+'</div>' : '')+
  '<p class="circuit-caption">'+pass.bits+' simulated qubits · 1 QAOA layer · probabilities from the browser state vector</p>'
}

el('circuitView').addEventListener('click', event => {
 const button = event.target.closest('button')
 if (!button) return
 const {stage, mask} = button.dataset
 if (stage !== undefined) circuitStage = Number(stage)
 if (mask !== undefined) inspectedMask = Number(mask)
 renderCircuit()
 const selector = stage !== undefined ? '[data-stage="'+stage+'"]' : '[data-mask="'+mask+'"]'
 el('circuitView').querySelector(selector).focus({preventScroll:true})
})
