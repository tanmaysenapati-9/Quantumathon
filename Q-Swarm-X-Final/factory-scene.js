// Orthographic camera and per-pixel depth make intersecting machinery and the floor
// occlude correctly from either side. The same renderer works offline and in tests.
(function(root){
  'use strict';
  const model=typeof module==='object'?require('./factory-model'):root.FactoryModel;
  const stationX=[-6.15,.08,6.5];
  function camera(width,height,yaw,pitch,focus=-1){
    const rad=Math.PI/180,c=Math.cos(yaw*rad),s=Math.sin(yaw*rad);
    const a=Math.sin(pitch*rad),b=Math.cos(pitch*rad);
    const cx=focus<0?0:stationX[focus],cz=focus<0?0:-.1;
    const halfX=focus<0?10.8:3.6,halfZ=focus<0?6.2:3.15;
    const side=Math.abs(c)*halfX+Math.abs(s)*halfZ;
    const depth=Math.abs(s)*halfX+Math.abs(c)*halfZ;
    const low=-depth*a-4.25*b,high=depth*a+.8*b;
    const scale=.92*Math.min(width/(2*side),height/(high-low));
    return function project(x,y,z){
      const dx=x-cx,dz=z-cz,front=s*dx+c*dz;
      return [width/2+scale*(c*dx-s*dz),height/2+scale*(a*front-b*y-(low+high)/2),b*front+a*y];
    };
  }
  function world(m,p){
    return [0,1,2].map(i=>m[i]*p[0]+m[i+4]*p[1]+m[i+8]*p[2]+m[i+12]);
  }
  function normal(a,b,c){
    const x=b.map((v,i)=>v-a[i]),y=c.map((v,i)=>v-a[i]);
    const n=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
    const len=Math.hypot(...n);return n.map(v=>v/len);
  }
  const rgb=Object.fromEntries(Object.entries(model.materials).map(([key,color])=>[key,[1,3,5].map(i=>parseInt(color.slice(i,i+2),16))]));
  function buffers(w,h){
    return {w,h,pixels:new Uint8ClampedArray(w*h*4),depth:new Float32Array(w*h),ids:new Int8Array(w*h)};
  }
  function raster(frame,p,q,r,color,id){
    const {w,h,depth,pixels,ids}=frame;
    const bx=q[0]-p[0],by=q[1]-p[1],cx=r[0]-p[0],cy=r[1]-p[1];
    const area=bx*cy-by*cx;
    if(area>=-.00001)return;
    const x0=Math.max(0,Math.ceil(Math.min(p[0],q[0],r[0])-.5)),x1=Math.min(w-1,Math.floor(Math.max(p[0],q[0],r[0])-.5));
    const y0=Math.max(0,Math.ceil(Math.min(p[1],q[1],r[1])-.5)),y1=Math.min(h-1,Math.floor(Math.max(p[1],q[1],r[1])-.5));
    const inv=1/area,du=cy*inv,dv=-by*inv,uz=q[2]-p[2],vz=r[2]-p[2];
    for(let y=y0;y<=y1;y++){
      const dy=y+.5-p[1],dx=x0+.5-p[0];
      let u=(dx*cy-dy*cx)*inv,v=(bx*dy-by*dx)*inv;
      for(let x=x0;x<=x1;x++,u+=du,v+=dv){
        if(u<-.000001||v<-.000001||u+v>1.000001)continue;
        const i=y*w+x,z=p[2]+u*uz+v*vz;
        // Compare at buffer precision and resolve equal-depth station picks consistently.
        const candidate=Math.fround(z);
        if(candidate<depth[i] || (candidate===depth[i] && id<=ids[i]))continue;
        depth[i]=z;ids[i]=id;
        pixels[i*4]=color[0];pixels[i*4+1]=color[1];pixels[i*4+2]=color[2];pixels[i*4+3]=255;
      }
    }
  }
  // Cache each mesh's transformed triangles. Static equipment reuses its geometry
  // across orbit and playback frames, including its precomputed lighting.
  const geometry=new WeakMap();
  function mesh(item){
    const m=model.matrix(item);
    const faces=model.shapes[item.shape].map(tri=>{
      const p=tri.map(v=>world(m,v)),n=normal(...p);
      const light=.66+.37*Math.max(0,-.38*n[0]+.86*n[1]+.32*n[2]);
      return {p,color:rgb[item.color].map(v=>Math.min(255,Math.round(v*light)))};
    });
    geometry.set(item,faces);return faces;
  }
  function render(frame,items,yaw,pitch,focus=-1){
    frame.depth.fill(-Infinity);frame.pixels.fill(0);frame.ids.fill(-1);
    const project=camera(frame.w,frame.h,yaw,pitch,focus);
    let triangles=0;
    for(const item of items){
      const faces=geometry.get(item)||mesh(item);triangles+=faces.length;
      for(const face of faces)raster(frame,...face.p.map(v=>project(...v)),face.color,item.station);
    }
    return triangles;
  }
  const views=new WeakMap();
  function draw(canvas,{yaw,pitch,time,active,quality,focus=-1}){
    const rect=canvas.getBoundingClientRect(),dpr=Math.min(Math.max(1.4,globalThis.devicePixelRatio||1),1.7);
    const scale=Math.min(dpr,(quality==='lite'?640:1100)/Math.max(1,rect.width));
    const w=Math.max(1,Math.round(rect.width*scale)),h=Math.max(1,Math.round(rect.height*scale));
    let view=views.get(canvas);
    if(!view||view.frame.w!==w||view.frame.h!==h){
      canvas.width=w;canvas.height=h;
      const frame=buffers(w,h);
      view={frame,image:new ImageData(frame.pixels,w,h),ctx:canvas.getContext('2d')};views.set(canvas,view);
    }
    const key=[quality,time,...active.map(slot=>slot?slot.job+':'+slot.start:'-')].join('/');
    if(key!==view.key){
      const next=model.build(time,active,quality==='lite');
      // The shape list is stable within each detail level.
      if(view.items&&view.quality===quality){
        for(let i=0;i<next.length;i++){
          const old=view.items[i],fresh=next[i];
          if(old.color===fresh.color&&['position','scale','rotation'].every(k=>old[k].every((v,j)=>v===fresh[k][j])))next[i]=old;
        }
      }
      view.items=next;view.quality=quality;view.key=key;
    }
    const triangles=render(view.frame,view.items,yaw,pitch,focus);
    view.ctx.putImageData(view.image,0,0);
    return {triangles,parts:view.items.length};
  }
  function pick(canvas,x,y){
    const view=views.get(canvas);if(!view)return -1;
    const r=canvas.getBoundingClientRect(),px=Math.floor((x-r.left)*view.frame.w/r.width),py=Math.floor((y-r.top)*view.frame.h/r.height);
    if(px<0||py<0||px>=view.frame.w||py>=view.frame.h)return -1;
    return view.frame.ids[py*view.frame.w+px];
  }
  function gltf(){
    const items=model.build(),data=[],accessors=[],bufferViews=[];
    function add(values){
      const start=data.length;data.push(...values);
      bufferViews.push({buffer:0,byteOffset:start*4,byteLength:values.length*4,target:34962});
      accessors.push({bufferView:bufferViews.length-1,componentType:5126,count:values.length/3,type:'VEC3'});
      return accessors.length-1;
    }
    const attrs={};
    for(const [shape,tris] of Object.entries(model.shapes)){
      const pos=add(tris.flat(2));accessors[pos].min=[-1,-1,-1];accessors[pos].max=[1,1,1];
      attrs[shape]={POSITION:pos,NORMAL:add(tris.flatMap(t=>{const n=normal(...t);return [...n,...n,...n];}))};
    }
    const palette=Object.keys(rgb),meshes=[],keys=new Map();
    const nodes=items.map(item=>{
      const key=item.shape+item.color;
      if(!keys.has(key)){
        keys.set(key,meshes.length);meshes.push({primitives:[{attributes:attrs[item.shape],material:palette.indexOf(item.color)}]});
      }
      return {mesh:keys.get(key),translation:item.position,rotation:item.rotation.map(v=>v||0),scale:item.scale,extras:{station:item.station}};
    });
    const bytes=new Uint8Array(new Float32Array(data).buffer);
    return {asset:{version:'2.0',generator:'Q-Swarm X'},scene:0,scenes:[{nodes:items.map((_,i)=>i)}],nodes,meshes,
      materials:palette.map(name=>({name,pbrMetallicRoughness:{baseColorFactor:rgb[name].map(v=>(v/255)**2.2).concat(1),metallicFactor:0,roughnessFactor:.8}})),
      accessors,bufferViews,buffers:[{byteLength:bytes.length,uri:'data:application/octet-stream;base64,'+btoa(String.fromCharCode(...bytes))}]};
  }
  const api={camera,buffers,render,raster,pick,draw,gltf};
  if(typeof module==='object')module.exports=api;else root.FactoryScene=api;
})(globalThis);
