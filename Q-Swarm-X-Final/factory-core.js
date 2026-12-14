// The process model uses integer minutes and one job per station at a time.
(function (root) {
  'use strict';
  const lab = typeof module === 'object' ? require('./learn-core.js') : root.QAOALab;
  const stations = ['Assembly', 'Inspection', 'Packing'];
  const initialJobs = [
    {name:'Assemble A', station:0, minutes:8, due:24, after:-1},
    {name:'Test A', station:1, minutes:5, due:25, after:0},
    {name:'Assemble B', station:0, minutes:4, due:6, after:-1},
    {name:'Pack B', station:2, minutes:4, due:12, after:2}
  ];
  const pairs = [[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]];
  const initialWeights = [5,2,0,0,4,3];

  function schedule(jobs, priority, outage=null) {
    const slots = Array(jobs.length).fill(null);
    const available = stations.map(() => 0);
    let now = 0;
    while (slots.includes(null)) {
      for (const j of priority) {
        const job = jobs[j];
        if (slots[j] || available[job.station] > now) continue;
        if (job.after !== -1 && (!slots[job.after] || slots[job.after].end > now)) continue;
        const end = now + job.minutes;
        if (outage && job.station===outage.station && now<outage.end && end>outage.start) continue;
        slots[j] = {job:j, station:job.station, start:now, end};
        available[job.station] = end;
      }
      if (slots.includes(null)) {
        const events=available.filter(t=>t>now);
        if(outage && outage.end>now)events.push(outage.end);
        const next=Math.min(...events);
        if (!Number.isFinite(next)) throw Error('Job dependencies form a cycle. Change a predecessor.');
        now = next;
      }
    }
    const finish = Math.max(...available);
    const late = slots.reduce((sum,s) => sum + Math.max(0, s.end-jobs[s.job].due), 0);
    const busy = stations.map((_,i) => jobs.reduce((sum,j) => sum+(j.station===i?j.minutes:0),0));
    return {slots,finish,late,busy};
  }
  function groupPlan(jobs, mask, outage=null) {
    const order = jobs.map((_,i)=>i);
    // A partition's group names are arbitrary. Try both priority orders.
    const plans = [0,1].map(first => {
      const ranked = order.slice().sort((a,b)=>(lab.bit(mask,a)^first)-(lab.bit(mask,b)^first));
      return schedule(jobs,ranked,outage);
    });
    return plans.sort((a,b)=>a.late-b.late || a.finish-b.finish)[0];
  }

  function noiseRun(graph, ideal, error, reversed, seed) {
    // Only measurement is noisy. The first physical readout channel is weakest.
    const rates = Array.from({length:graph.n},(_,i)=>error*((reversed ? graph.n-1-i : i)===0 ? 1 : .25));
    let probabilities = ideal.slice();
    for (let q=0;q<rates.length;q++) {
      probabilities = probabilities.map((p,i)=>(1-rates[q])*p + rates[q]*probabilities[i^(1<<q)]);
    }
    const run = lab.sample(graph,probabilities,1024,0,seed);
    // Invert the known attenuation of each measured two-bit parity.
    const corrected = graph.edges.reduce((total,[a,b,w])=>{
      const zz = run.frequency.reduce((sum,p,i)=>sum+p*(lab.bit(i,a)===lab.bit(i,b)?1:-1),0);
      return total + w*(1-zz/((1-2*rates[a])*(1-2*rates[b])))/2;
    },0);
    return {...run,corrected};
  }
  function solve(jobs, weights, error, outage=null) {
    const order = jobs.map((_,i)=>i);
    const baseline = schedule(jobs,order,outage);
    const graph = {n:jobs.length,edges:pairs.flatMap(([a,b],i)=>weights[i]>0?[[a,b,weights[i]]]:[])};
    const optimum = lab.exact(graph);
    const search = lab.optimize(graph,{iterations:12,shots:256,gamma:.2,beta:.35});
    const state = lab.state(graph,1,search.best.gamma,search.best.beta);
    const ideal = noiseRun(graph,state.probabilities,0,false,413);
    const direct = noiseRun(graph,state.probabilities,error,false,413);
    const reverse = noiseRun(graph,state.probabilities,error,true,413);
    // Use the direct noisy measurement and score only strings actually observed.
    const observed = direct.counts.map((count,mask)=>({mask,count,cut:lab.cut(graph,mask)}))
      .filter(x=>x.count).sort((a,b)=>b.cut-a.cut || b.count-a.count || a.mask-b.mask);
    const selected = observed[0];
    const proposed = groupPlan(jobs,selected.mask,outage);
    const dueDate = schedule(jobs,order.slice().sort((a,b)=>jobs[a].due-jobs[b].due),outage);
    return {outage,searchTrace:search.trace,graph,optimum,angles:search.best,ideal,direct,reverse,selected,baseline,proposed,dueDate,observed};
  }
  const api = {stations,initialJobs,initialWeights,pairs,schedule,groupPlan,noiseRun,solve};
  if (typeof module === 'object') module.exports=api;
  else root.Factory=api;
})(globalThis);
