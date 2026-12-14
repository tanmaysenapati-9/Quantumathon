// Trace exposed pixel edges of one dark component. Branches or extra loops
// indicate a diagonal ambiguity, a hole or disconnected artwork.
function traceArtwork(data,size){
 const edges=new Map()
 function add(a,b){if(edges.has(a))throw Error('The outline touches itself. Separate the touching edges.');edges.set(a,b)}
 const dark=(x,y)=>x>=0&&x<size&&y>=0&&y<size&&data[y*size+x]
 const key=(x,y)=>y*(size+1)+x
 for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(dark(x,y)){
  if(!dark(x,y-1))add(key(x,y),key(x+1,y))
  if(!dark(x+1,y))add(key(x+1,y),key(x+1,y+1))
  if(!dark(x,y+1))add(key(x+1,y+1),key(x,y+1))
  if(!dark(x-1,y))add(key(x,y+1),key(x,y))
 }
 if(!edges.size)throw Error('Use a dark filled silhouette on a light or transparent background.')
 const first=edges.keys().next().value,points=[]
 let current=first
 do{
  points.push([current%(size+1),Math.floor(current/(size+1))])
  const next=edges.get(current);edges.delete(current);current=next
 }while(current!==first&&current!==undefined)
 if(edges.size||current!==first)throw Error('Artwork needs review. Use one connected silhouette without holes.')
 const corners=points.filter((p,i)=>{
  const a=points[(i+points.length-1)%points.length],b=points[(i+1)%points.length]
  return (p[0]-a[0])*(b[1]-p[1])!==(p[1]-a[1])*(b[0]-p[0])
 })
 if(corners.length<3)throw Error('The image is too small to trace.')
 const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1])
 const mid=[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2]
 const scale=86/Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))
 return corners.map(p=>p.map((v,i)=>50+(v-mid[i])*scale))
}
async function readArtwork(file){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Choose a PNG, JPEG or WebP image.')
 const bitmap=await createImageBitmap(file)
 const size=96,canvas=document.createElement('canvas')
 canvas.width=canvas.height=size
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='white';ctx.fillRect(0,0,size,size)
 const scale=size/Math.max(bitmap.width,bitmap.height),w=bitmap.width*scale,h=bitmap.height*scale
 ctx.drawImage(bitmap,(size-w)/2,(size-h)/2,w,h);bitmap.close()
 const pixel=ctx.getImageData(0,0,size,size).data
 return traceArtwork(Array.from({length:size*size},(_,i)=>(pixel[4*i]*.299+pixel[4*i+1]*.587+pixel[4*i+2]*.114)<128),size)
}
function outlineError(shape,count){
 const slots=sampleOutline(shape,count)
 function segmentDistance(p,a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy
  const t=den?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den)):0
  return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)
 }
 const geom=outlineGeometry(shape)
 const probes=Array.from({length:192},(_,i)=>geom.at(i*geom.perimeter/192)).concat(shape)
 return Math.max(...probes.map(p=>Math.min(...slots.map((a,i)=>segmentDistance(p,a,slots[(i+1)%count])))))
}
