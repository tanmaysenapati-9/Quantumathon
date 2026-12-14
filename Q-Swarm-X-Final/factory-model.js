// Reusable geometry for the factory floor. Y is up. All dimensions are scene units.
(function(root){
  'use strict';
  const materials={
    concrete:'#b6c3c1', edge:'#61787b', seam:'#9baea9', lane:'#efd475',
    blue:'#28576d', frame:'#354b54', foot:'#556971', steel:'#b4c7c9',
    enamel:'#e7ede4', panel:'#c1d3ce', inset:'#25383e', screen:'#72c5c4',
    orange:'#ed8548', amber:'#ffc663', carton:'#b98154', paper:'#e3bb85',
    active:'#41eba9', idle:'#516965', parts:'#7ba7b9', pallet:'#947453'
  };
  const vertices=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
  const cubeFaces=[[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]];
  function triangulate(verts,faces){
    const tris=[];
    for(const face of faces)for(let i=1;i<face.length-1;i++)tris.push([verts[face[0]],verts[face[i]],verts[face[i+1]]]);
    return tris;
  }
  function cylinder(n){
    const v=[],faces=[];
    for(const height of [-1,1])for(let i=0;i<n;i++)v.push([Math.cos(i*2*Math.PI/n),height,Math.sin(i*2*Math.PI/n)]);
    for(let i=0;i<n;i++){const j=(i+1)%n;faces.push([i,i+n,j+n,j]);}
    const ring=Array.from({length:n},(_,i)=>i);faces.push(ring,ring.map(i=>i+n).reverse());
    return triangulate(v,faces);
  }
  const shapes={box:triangulate(vertices,cubeFaces),round:cylinder(12)};
  function build(time=0,active=[],minimal=false){
    const items=[];
    function part(shape,x,y,z,w,h,d,color,station=-1,rotation=[0,0,0,1]){
      items.push({shape,position:[x,y,z],scale:[w/2,h/2,d/2],color,station,rotation});
    }
    const box=(...args)=>part('box',...args);
    const cyl=(x,y,z,d,h,color,station)=>part('round',x,y,z,d,h,d,color,station);
    function bar(a,b,w,d,color,station,shape='box'){
      const [x,y,z]=a.map((v,i)=>b[i]-v),len=Math.hypot(x,y,z);
      const half=Math.sqrt((1+y/len)/2);
      const rot=half<1e-7?[1,0,0,0]:[z/(2*len*half),0,-x/(2*len*half),half];
      part(shape,...a.map((v,i)=>(v+b[i])/2),w,len,d,color,station,rot);
    }
    function crate(x,y,z,w,h,d,s){
      box(x,y+h/2,z,w,h,d,'carton',s);box(x,y+h+.012,z,w*.19,.024,d+.02,'paper',s);
      if(!minimal)box(x+w*.24,y+h*.52,z+d/2+.01,w*.24,h*.33,.02,'enamel',s);
    }
    // Low open perimeter keeps machinery visible through a full camera orbit.
    box(0,-.44,0,21.6,.7,12.4,'edge');box(0,-.045,0,21.6,.1,12.4,'concrete');
    if(!minimal){
      for(let x=-8;x<=8;x+=4)box(x,.012,0,.024,.012,12.2,'seam');
      for(const z of [-4,0,4])box(0,.012,z,21.5,.012,.024,'seam');
      for(const z of [3.1,5.15])box(0,.025,z,20.8,.014,.09,'lane');
      for(let x=-9;x<=9;x+=2)box(x,.025,4.1,.9,.014,.065,'enamel');
    }
    function base(x,z,w,d,s){
      box(x,.10,z,w,.18,d,'foot',s);box(x,.2,z,w-.15,.08,d-.15,'steel',s);
    }
    function tower(x,z,s){
      box(x,.87,z,.4,1.67,.48,'blue',s);box(x,1.7,z,.75,.65,.5,'enamel',s);
      box(x,1.74,z+.255,.54,.36,.035,'screen',s);
      cyl(x,2.25,z,.12,.47,'frame',s);cyl(x,2.53,z,.22,.2,active[s]?'active':'idle',s);
    }
    function conveyor(x,z,w,s){
      for(const dx of [-w/2+.45,w/2-.45])for(const dz of [-.57,.57]){
        box(x+dx,.54,z+dz,.16,.98,.16,'frame',s);
        box(x+dx,.09,z+dz,.42,.14,.42,'foot',s);
      }
      box(x,1.08,z,w,.31,1.62,'blue',s);box(x,1.27,z,w-.1,.14,1.35,'inset',s);
      for(const side of [-.81,.81])box(x,1.38,z+side,w,.12,.12,'steel',s);
      if(!minimal)for(let dx=-w/2+.22;dx<w/2;dx+=.42)
        bar([x+dx,1.36,z-.61],[x+dx,1.36,z+.61],.13,.13,'steel',s,'round');
    }
    function phase(s){return active[s]?Math.max(0,time-active[s].start):0;}
    // An articulated assembly arm follows a repeating tool cycle during assigned work.
    base(-6,0,6.2,5.15,0);
    cyl(-7.22,.57,-.5,1.84,.65,'frame',0);cyl(-7.22,1.05,-.5,1.52,.38,'orange',0);
    const p=phase(0),bend=Math.sin(p*Math.PI)*.49,reach=Math.cos(p*Math.PI)*.34;
    const shoulder=[-7.22,1.4,-.5],elbow=[-6.72+bend,3.65,-.65],wrist=[-5.12+reach,2.93+bend,.33];
    bar(shoulder,elbow,.71,.75,'orange',0);bar(elbow,wrist,.59,.64,'orange',0);
    for(const joint of [shoulder,elbow,wrist]){
      const [x,y,z]=joint;bar([x,y,z-.45],[x,y,z+.45],.72,.72,'frame',0,'round');
      bar([x,y,z+.45],[x,y,z+.51],.4,.4,'steel',0,'round');
    }
    box(wrist[0],wrist[1]-.44,wrist[2],.35,.76,.38,'steel',0);
    for(const dx of [-.2,.2])box(wrist[0]+dx,wrist[1]-.88,wrist[2],.11,.35,.28,'frame',0);
    conveyor(-4.89,1.05,3.15,0);box(-4.9,1.58,1.05,.68,.38,.73,'parts',0);
    tower(-8.33,1.9,0);
    // Enclosed optical inspection cell with scanning bridge and control cabinet.
    base(.15,-.55,5.75,5.55,1);
    conveyor(.35,.36,5.1,1);
    for(const z of [-.7,1.45]){
      box(-.32,2.45,z,.64,2.45,.48,'enamel',1);box(-.32,2.09,z,.69,.19,.52,'blue',1);
    }
    box(-.32,3.72,.38,.88,.63,2.74,'enamel',1);box(-.32,3.72,1.77,.63,.28,.036,'blue',1);
    const scan=.45*Math.sin(phase(1)*Math.PI);
    box(-.32,3.22,.32+scan,.44,.44,.48,'inset',1);cyl(-.32,2.91,.32+scan,.24,.26,'screen',1);
    box(.1+Math.sin(phase(1))*.55,1.58,.35,.85,.41,.76,'parts',1);
    box(1.78,1.18,-2.1,1.09,1.91,.84,'enamel',1);
    if(!minimal)for(let i=0;i<5;i++)box(1.78,1.04+i*.12,-1.67,.64,.04,.02,'foot',1);
    tower(-2.1,1.87,1);
    // Packing line and pallet of completed cartons.
    base(6.43,-.15,5.43,5.4,2);conveyor(6.38,.76,4.65,2);
    for(const z of [-.11,1.65])box(6.81,2.05,z,.37,1.67,.33,'orange',2);
    box(6.81,2.98,.77,.51,.35,2.12,'orange',2);
    box(6.81,2.71,.77,.31,.29,1.83,'frame',2);
    crate(5.3+(phase(2)%2)*.86,1.44,.77,.76,.64,.73,2);
    tower(8.54,2.04,2);
    for(let i=0;i<3;i++)box(6.45+(i-1)*.64,.4,-1.79,.5,.22,1.5,'pallet',2);
    crate(6.10,.51,-1.82,.86,.74,1.08,2);crate(7.02,.51,-1.82,.86,.74,1.08,2);
    // Stock rack and utilities behind the cells.
    for(const x of [-7.9,-3.9])for(const z of [-4.95,-3.68])box(x,1.41,z,.13,2.8,.13,'blue');
    for(const y of [.38,1.5,2.65])box(-5.9,y,-4.31,4.3,.14,1.53,'orange');
    for(const y of [.46,1.58])for(let i=0;i<3;i++)crate(-7.25+i*1.25,y,-4.31,.96,.72,1.01);
    for(const x of [4.3,5.55]){
      cyl(x,1.02,-4.3,.96,1.98,'steel');cyl(x,2.1,-4.3,.68,.18,'frame');
      if(!minimal)for(const y of [.46,1.57])cyl(x,y,-4.3,1.01,.09,'blue');
    }
    bar([4.3,2.28,-4.3],[5.55,2.28,-4.3],.14,.14,'orange',-1,'round');
    return items;
  }
  function matrix(item){
    const [x,y,z,w]=item.rotation,[a,b,c]=item.scale,[u,v,t]=item.position;
    return [(1-2*(y*y+z*z))*a,2*(x*y+w*z)*a,2*(x*z-w*y)*a,0,
      2*(x*y-w*z)*b,(1-2*(x*x+z*z))*b,2*(y*z+w*x)*b,0,
      2*(x*z+w*y)*c,2*(y*z-w*x)*c,(1-2*(x*x+y*y))*c,0,u,v,t,1];
  }
  const api={materials,shapes,build,matrix};
  if(typeof module==='object')module.exports=api;else root.FactoryModel=api;
})(globalThis);
