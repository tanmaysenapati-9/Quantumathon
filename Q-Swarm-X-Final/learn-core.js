/* Q-Swarm X Academy: exact small-statevector simulator for Max-Cut QAOA.
   CommonJS + browser global, no libraries, no network and no hardware claims. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.QAOALab = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function checkGraph(graph) {
    if (!graph || !Number.isInteger(graph.n) || graph.n < 2 || graph.n > 6) throw Error('Choose 2–6 vertices.');
    const seen = new Set();
    for (const e of graph.edges || []) {
      if (!Array.isArray(e) || (e.length !== 2 && e.length !== 3) || (e.length === 3 && (!Number.isFinite(e[2]) || e[2] <= 0)) || !e.slice(0,2).every(v => Number.isInteger(v) && v >= 0 && v < graph.n) || e[0] === e[1]) throw Error('Invalid graph edge.');
      const id = e.slice(0,2).sort((a,b)=>a-b).join(':');
      if (seen.has(id)) throw Error('Duplicate graph edge.');
      seen.add(id);
    }
    return graph;
  }
  const bit = (mask, q) => (mask >> q) & 1;
  const bitstring = (mask, n) => Array.from({length:n}, (_, i) => bit(mask, n-i-1)).join('');
  function cut(graph, mask) {return graph.edges.reduce((sum, [a,b,w=1]) => sum + (bit(mask,a) !== bit(mask,b) ? w : 0), 0);}
  function exact(graph) {
    checkGraph(graph);
    let optimum = -1, assignments = [];
    for (let s=0;s<(1<<graph.n);s++) {
      const c = cut(graph,s);
      if (c > optimum) {optimum = c; assignments=[s];}
      else if (c === optimum) assignments.push(s);
    }
    return {score:optimum, assignments};
  }
  function state(graph, layers, gamma, beta) {
    checkGraph(graph);
    if (!Number.isInteger(layers) || layers < 0 || layers > 5) throw Error('Circuit depth must be 0–5.');
    if (!Number.isFinite(gamma) || !Number.isFinite(beta)) throw Error('Invalid QAOA angle.');
    const size = 1 << graph.n, a = new Float64Array(size), b = new Float64Array(size), amplitude = 1/Math.sqrt(size);
    a.fill(amplitude); // Initial |+>^n = H^n |0>^n
    for(let layer=0;layer<layers;layer++) {
      // U_C(gamma) = exp(-i gamma C); C(z) = total weight of cut edges.
      for(let s=0;s<size;s++) {
        const phase=-gamma*cut(graph,s), c=Math.cos(phase), t=Math.sin(phase);
        const r=a[s], im=b[s]; a[s]=r*c-im*t; b[s]=r*t+im*c;
      }
      // U_B(beta) = exp(-i beta sum_i X_i) = product of RX(2 beta).
      const c=Math.cos(beta), t=Math.sin(beta);
      for(let q=0;q<graph.n;q++) for(let s=0;s<size;s++) {
        const flag=1<<q;
        if(s&flag) continue;
        const k=s|flag, r0=a[s], i0=b[s], r1=a[k], i1=b[k];
        a[s]=c*r0+t*i1; b[s]=c*i0-t*r1;
        a[k]=c*r1+t*i0; b[k]=c*i1-t*r0;
      }
    }
    const probabilities=Array.from(a, (v,i) => v*v+b[i]*b[i]);
    const expectation=probabilities.reduce((sum,p,i)=>sum+p*cut(graph,i),0);
    const optimum=exact(graph);
    const success=optimum.assignments.reduce((sum,s)=>sum+probabilities[s],0);
    const peak=probabilities.reduce((best,p,i)=>p>probabilities[best]?i:best,0);
    return { probabilities, expectation, success, peak, optimum:optimum.score };
  }
  function rng(seed) {let x=seed>>>0;return function () {x+=0x6D2B79F5; let z=x; z=Math.imul(z^(z>>>15),z|1); z^=z+Math.imul(z^(z>>>7),z|61);return ((z^(z>>>14))>>>0)/4294967296;};}
  function sample(graph, probabilities, shots, readoutError=0, seed=431) {
    checkGraph(graph);
    if(!Number.isInteger(shots)||shots<1||shots>100000) throw Error('Shot count out of range.');
    if(!(readoutError>=0&&readoutError<=1)) throw Error('Readout error must be between 0 and 1.');
    const random=rng(seed), counts=Array(probabilities.length).fill(0);
    let accum=[], total=0;
    probabilities.forEach(p=>{total+=p;accum.push(total)});
    if(Math.abs(total-1)>1e-7) throw Error('Invalid distribution.');
    for(let k=0;k<shots;k++) {
      const r=random(),s=Math.min(accum.findIndex(p=>r<p) === -1?accum.length-1:accum.findIndex(p=>r<p),accum.length-1);
      let measured=s;
      for(let q=0;q<graph.n;q++)if(random()<readoutError)measured^=(1<<q);
      counts[measured]++;
    }
    const optimal=exact(graph), score=counts.reduce((sum,c,i)=>sum+c*cut(graph,i),0)/shots;
    const success=optimal.assignments.reduce((sum,s)=>sum+counts[s],0)/shots;
    return {counts,frequency:counts.map(x=>x/shots),mean:score,success,shots};
  }
  function optimize(graph, {layers=1,shots=512,readoutError=0,iterations=20,seed=19,gamma=0.7,beta=0.35}={}) {
    checkGraph(graph);
    let trace=[],bestScore=-Infinity,best={gamma,beta},chosen={gamma,beta};
    const angles=[{g:0,b:0},{g:.4,b:0},{g:-.4,b:0},{g:0,b:.20},{g:0,b:-.20},{g:.27,b:.14},{g:-.27,b:-.14}];
    for(let k=0;k<iterations;k++) {
      const delta=k>9?0.40:1;
      let winner=null;
      for(let j=0;j<angles.length;j++) {
        const a=angles[j];
        const g=((chosen.gamma+a.g*delta)%(Math.PI*2)+Math.PI*2)%(Math.PI*2);
        const b=((chosen.beta+a.b*delta)%(Math.PI/2)+Math.PI/2)%(Math.PI/2);
        const q=state(graph,layers,g,b);
        const reading=sample(graph,q.probabilities,shots,readoutError,(seed+k*200+j*13)>>>0);
        if(!winner || reading.mean>winner.sampled){winner={gamma:g,beta:b,sampled:reading.mean,expected:q.expectation,probability:q.success};}
      }
      chosen={gamma:winner.gamma,beta:winner.beta};
      if(winner.sampled>bestScore){bestScore=winner.sampled;best={gamma:chosen.gamma,beta:chosen.beta};}
      trace.push({...winner,iteration:k+1,bestSampled:bestScore});
    }
    return {trace, best,final:chosen,exact:exact(graph).score};
  }
  const presets={
    pair:{name:'One edge',n:2,edges:[[0,1]],points:[[130,154],[360,154]]},
    triangle:{name:'Triangle',n:3,edges:[[0,1],[1,2],[0,2]],points:[[245,65],[120,252],[370,252]]},
    square:{name:'Square cycle',n:4,edges:[[0,1],[1,2],[2,3],[3,0]],points:[[125,75],[360,75],[360,248],[125,248]]},
    pentagon:{name:'Five-node cycle',n:5,edges:[[0,1],[1,2],[2,3],[3,4],[4,0]],points:[[245,48],[388,138],[329,280],[160,280],[95,138]]}
  };
  return {checkGraph,bit,bitstring,cut,exact,state,sample,optimize,presets};
});
