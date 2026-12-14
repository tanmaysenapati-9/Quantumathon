// A time slot permits one move to an adjacent aisle cell or one wait.
// Higher-priority routes reserve their cells, transitions and final parking cells.
const trafficHorizon = 64
const cellNumber = ([x, y]) => y * 32 + x
const cellPoint = number => [number % 32, Math.floor(number / 32)]
const cellDistance = (a, b) =>
 Math.abs(a % 32 - b % 32) + Math.abs(Math.floor(a / 32) - Math.floor(b / 32))

const warehouseNeighbours = new Map()
for (let y = 1; y <= 14; y++) {
 for (let x = 1; x <= 27; x++) {
  if (blocked(x, y)) continue
  const adjacent = [[x+1,y],[x-1,y],[x,y+1],[x,y-1],[x,y]].filter(([a,b]) =>
   a >= 1 && a <= 27 && b >= 1 && b <= 14 && !blocked(a,b))
  warehouseNeighbours.set(cellNumber([x,y]), adjacent.map(cellNumber))
 }
}

class Reservations {
 constructor() {
  this.occupied = Array.from({length:trafficHorizon+1}, () => new Set())
  this.edges = Array.from({length:trafficHorizon+1}, () => new Set())
  this.lastVisit = new Map()
 }
 reserve(route) {
  for (let time = 0; time <= trafficHorizon; time++) {
   const cell = route[Math.min(time, route.length-1)]
   this.occupied[time].add(cell)
   this.lastVisit.set(cell, Math.max(time, this.lastVisit.get(cell) ?? -1))
   if (time && time < route.length) this.edges[time].add(route[time-1]*512+cell)
  }
 }
 allows(previous, next, time) {
  return !this.occupied[time].has(next) && !this.edges[time].has(next*512+previous)
 }
}

// Search cell/time states in order of elapsed slots plus Manhattan distance.
function planTrafficLeg(start, goal, fromTime, reservations, park) {
 if (park && reservations.occupied[trafficHorizon].has(goal)) return null
 const buckets = Array.from({length:trafficHorizon+1}, () => [])
 const startKey = fromTime*512+start
 const initialScore = fromTime+cellDistance(start, goal)
 if (initialScore > trafficHorizon) return null
 const parent = new Map([[startKey, -1]])
 buckets[initialScore].push(startKey)
 for (const bucket of buckets) {
  while (bucket.length) {
   const key = bucket.pop()
   const cell = key % 512, time = Math.floor(key/512)
   if (cell === goal && (!park || (reservations.lastVisit.get(goal) ?? -1) < time)) {
    const route = []
    for (let walk=key; walk!==-1; walk=parent.get(walk)) route.push(walk%512)
    return route.reverse()
   }
   for (const next of warehouseNeighbours.get(cell)) {
    const score = time+1+cellDistance(next,goal)
    const nextKey = (time+1)*512+next
    if (score>trafficHorizon || parent.has(nextKey) || !reservations.allows(cell,next,time+1)) continue
    parent.set(nextKey,key)
    buckets[score].push(nextKey)
   }
  }
 }
 return null
}

function reserveFleet(jobs) {
 const movers = jobs.filter(job=>job.goals.length)
 const stationary = jobs.filter(job=>!job.goals.length)
 const orders = [movers, movers.slice().reverse(),
  movers.slice().sort((a,b)=>cellDistance(b.start,b.goals[0])-cellDistance(a.start,a.goals[0]))]
 for (const ordered of orders) {
  const table = new Reservations()
  const routes = new Map()
  for (const job of stationary) {
   table.reserve([job.start])
   routes.set(job.id,[job.start])
  }
  for (const job of ordered) {
   let sequence = [job.start]
   for (const [index,goal] of job.goals.entries()) {
    const leg = planTrafficLeg(sequence.at(-1), goal, sequence.length-1, table, index===job.goals.length-1)
    if (!leg) { sequence=null; break }
    sequence.push(...leg.slice(1))
   }
   if (!sequence) break
   routes.set(job.id,sequence)
   table.reserve(sequence)
  }
  if (routes.size===jobs.length) return routes
 }
 return null
}

function trafficConflictCount(routes) {
 // Count each pair once per slot, including parked units until the final arrival.
 const end = Math.max(...routes.map(route=>route.length))
 let count = 0
 for (let time=1; time<end; time++) {
  const moves = routes.map(route=>[
   route[Math.min(time-1,route.length-1)], route[Math.min(time,route.length-1)]
  ])
  for (let i=0; i<moves.length; i++) for (let j=i+1; j<moves.length; j++) {
   const [from,to]=moves[i], [otherFrom,otherTo]=moves[j]
   if (to===otherTo || (from===otherTo && otherFrom===to)) count++
  }
 }
 return count
}
