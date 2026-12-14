let trafficRun = null

function initializeTraffic() {
 el('trafficControl').hidden = Boolean(air)
 const enabled = !air && el('trafficSwitch').checked
 el('trafficPanel').hidden = !enabled
 trafficRun = null
 if (!enabled) return
 const original = units.map(unit=>[unit.p,...unit.route].map(cellNumber))
 trafficRun = {
  progress:0, tick:0, waits:0, queued:false, blocked:false,
  originalConflicts:trafficConflictCount(original), auditedConflicts:null
 }
 for (const unit of units) unit.cell = unit.p.slice()
 installTrafficRoutes()
}

function installTrafficRoutes() {
 const jobs = units.map(unit=>{
  const goals = []
  if (!unit.off && !unit.job.hit) goals.push(cellNumber(unit.job.p))
  if (!unit.off && unit.extra && unit.extra !== unit.job && !unit.extra.hit) goals.push(cellNumber(unit.extra.p))
  return {id:unit.i,start:cellNumber(unit.cell),goals}
 })
 const routes = reserveFleet(jobs)
 const conflicts = routes && trafficConflictCount(Array.from(routes.values()))
 trafficRun.projectedDistance = routes ? travel + Array.from(routes.values()).reduce((sum, route) =>
  sum + lengthOf(route.map(cellPoint)), 0) : null
 trafficRun.auditedConflicts = conflicts
 trafficRun.blocked = !routes || conflicts !== 0
 if (trafficRun.blocked) {
  for (const unit of units) unit.route=[]
  playing=false
  const parked = units.find(unit=>unit.off && targets.some(target=>!target.hit && dist(target.p,unit.cell)===0))
  el('log').textContent = parked ?
   'Fleet on hold. Robot '+(parked.i+1)+' stopped on an unfinished target at ('+parked.cell.join(', ')+'). Reset to clear the occupied target.' :
   'Fleet on hold. The planner could not reserve a complete schedule within 64 slots. Reset or change the fleet size to try another layout.'
  el('fail').disabled=true
  return
 }
 for (const unit of units) unit.route = routes.get(unit.i).slice(1).map(cellPoint)
}

function applyTrafficFailure() {
 trafficRun.queued=false
 const stopped=units.filter(unit=>!unit.off && !unit.job.hit)
  .sort((a,b)=>b.route.length-a.route.length)[0]
 if (!stopped) return
 const openJob=stopped.job
 stopped.off=true
 stopped.route=[]
 failed=true
 const fleet=units.filter(unit=>!unit.off)
 function estimate(unit) {
  const pending=unit.job.hit ? [] : path(unit.cell,unit.job.p,false).slice(1)
  const endpoint=pending.at(-1) || unit.cell
  return pending.length+path(endpoint,openJob.p,false).length-1
 }
 const ranked=fleet.map(unit=>({unit,score:estimate(unit)})).sort((a,b)=>a.score-b.score)
 const receiver=ranked[0].unit
 if (receiver.job.hit) receiver.job=openJob
 else receiver.extra=openJob
 el('log').textContent='Robot '+(stopped.i+1)+' stopped at cell ('+stopped.cell.join(', ')+'). Robot '+(receiver.i+1)+' takes its unfinished target. The fleet has replanned around the occupied cell.'
 installTrafficRoutes()
}

function requestTrafficFailure() {
 if (failed || trafficRun.queued || finished || trafficRun.blocked) return
 el('fail').disabled=true
 if (trafficRun.progress>0) {
  trafficRun.queued=true
  el('log').textContent='Failure queued. The fleet will finish its current grid movement and replan at the next cell boundary.'
 } else applyTrafficFailure()
 draw()
 statusUI()
}

function advanceTraffic(dt) {
 let available = dt*0.75
 while (available>1e-10 && !finished && !trafficRun.blocked) {
  const amount = Math.min(available,1-trafficRun.progress)
  available -= amount
  trafficRun.progress += amount
  seconds += amount/0.75
  for (const unit of units) {
   if (!unit.route.length) continue
   const next = unit.route[0]
   travel += dist(unit.cell,next)*amount
   unit.p = unit.cell.map((value,i)=>value+(next[i]-value)*trafficRun.progress)
  }
  if (trafficRun.progress < 1-1e-10) continue
  trafficRun.progress=0
  trafficRun.tick++
  for (const unit of units) {
   if (!unit.route.length) continue
   const arrived=unit.route.shift()
   if (dist(arrived,unit.cell)===0) trafficRun.waits++
   unit.cell=unit.p=arrived
   if (!unit.job.hit && dist(arrived,unit.job.p)===0) {
    unit.job.hit=true
    if (unit.extra) unit.job=unit.extra
   }
  }
  if (targets.every(target=>target.hit) && units.every(unit=>!unit.route.length)) {
   playing=false
   finished=true
   if (trafficRun.queued) el('log').textContent='All targets were reached before the queued failure took effect.'
   trafficRun.queued=false
   el('fail').disabled=true
   statusUI()
  } else if (trafficRun.queued) {
   applyTrafficFailure()
   statusUI()
  }
 }
 draw()
}

function renderTrafficPanel() {
 if (!trafficRun) return
 el('rawConflicts').textContent=trafficRun.originalConflicts
 el('reservedConflicts').textContent=trafficRun.blocked?'Held':trafficRun.auditedConflicts
 el('robotWaits').textContent=trafficRun.waits
 el('trafficSlot').textContent=trafficRun.tick
 const projection = trafficRun.projectedDistance
 el('trafficDistance').textContent = 'Initial assignment '+results[method].total.toFixed(1)+' m · '+
  (projection === null ? 'Schedule on hold' : 'Projected travel '+projection.toFixed(1)+' m')
}
function trafficOverlay() {
 if (!trafficRun || finished || trafficRun.blocked) return ''
 return units.filter(unit=>unit.route.length).map(unit=>{
  const next=unit.route[0]
  const waiting=dist(unit.cell,next)===0
  const color=waiting?'#ffd37b':'#65d9c9'
  return group(next,'<rect x="-13" y="-13" width="26" height="26" rx="5" fill="'+color+'" fill-opacity=".12" stroke="'+color+'" stroke-dasharray="4 3"><title>Robot '+(unit.i+1)+(waiting?' waits':' reserves this cell')+'</title></rect>')
 }).join('')
}
