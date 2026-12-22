import sharp from 'sharp'
import { writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
await mkdir('sprites',{recursive:true})
const width=640, half=width/2, waist=664, topH=680, legH=560, height=1216
const clear={r:0,g:0,b:0,alpha:0}
const blank=(width,height)=>sharp({create:{width,height,channels:4,background:clear}})
const png=src=>src.png().toBuffer()
const place=(input,left,top)=>({input,left,top})
const crop=(left,top,width,height)=>({left,top,width,height})
const raw=(b,w,h)=>sharp(b,{raw:{width:w,height:h,channels:4}})
const sources=async (name,box,w,h)=>{
 const data=await sharp('sources/'+name+'.png').extract(box).resize(w,h,{fit:'fill'}).raw().toBuffer()
 // Suppress faint alpha spill outside the crayon outlines when packing frames.
 for(let i=3;i<data.length;i+=4){
   data[i]=Math.round(255*Math.max(0,Math.min(1,(data[i]-15)/231)))
   if(data[i]===0)data.fill(0,i-3,i)
 }
 return png(raw(data,w,h))
}
// Source rectangle, center of cord, and scale. The cord doubles as the layer join.
const arms=[
 ['low',crop(110,40,630,780),423,794,.504,.515],
 ['low',crop(908,40,800,780),1311,794,.504,.515],
 ['square',crop(66,0,1400,984),757,957,.444,.454],
 ['high',crop(72,34,1100,1100),621,1105,.504,.493],
 ['reach',crop(207,100,610,1330),506,1403,.51,.496]
]
const uppers=[]
for(const [name,box,cx,cy,sx,sy] of arms){
 const w=Math.round(box.width*sx),h=Math.round(box.height*sy)
 const input=await sources(name,box,w,h)
 const left=half-Math.round((cx-box.left)*sx),top=waist-Math.round((cy-box.top)*sy)
 uppers.push(await png(blank(width,topH).composite([place(input,left,top)])))
}
// The planted leg stays at the same point for each step. Extract the rising
// leg along the gap between the two thighs, retaining its full silhouette.
const legs=[
 ['lower',214,31,524,540],['lower',627,31,524,512],['lower',1043,31,524,496],
 ['step',217,629,584,496],['step',632,629,584,496],['step',1043,629,584,496]
]
const base=[], lower=[]
for(let i=0;i<legs.length;i++){
 const [name,cx,cy,h,outH]=legs[i],w=i<3?368:352
 const input=await sources(name,crop(cx-200,cy,400,h),w,outH)
 const plate=await png(blank(width,legH).composite([place(input,half-w/2,0)]))
 base.push(plate)
}
const mirror=buf=>png(sharp(buf).flop())
const straight=await sharp(base[2]).raw().toBuffer()
for(let i=0;i<6;i++){
 if(i<3){lower.push(base[i]);continue}
 const data=await sharp(base[i]).raw().toBuffer()
 // Sample up to the split in the cloth at the crotch. Join the two sides
 // within the cloth, never running a cut through a calf or foot.
 const edge=[0,0,0,10,23,32][i]
 for(let y=0;y<legH;y++){
   const cut=y>350 ? half-110 : half-Math.round(edge*Math.min(1,Math.max(0,(y-78)/31)))
   const n=4*(y*width+cut)
   data.fill(0,n,4*(y+1)*width)
   const start=4*(y*width+(y<110 ? cut : half))
   straight.copy(data,start,start,4*(y+1)*width)
 }
 lower.push(await png(raw(data,width,legH)))
}
const armLabels=['folded','head','elbow-90','elbow-135','extended']
const legLabels=['tiptoe','heel-lift','planted','knee-135','knee-90','knee-75']
const atlas=async (pics,cols,w,h,file)=>{
 const buf=await png(blank(w*cols,h*Math.ceil(pics.length/cols)).composite(pics.map((b,i)=>place(b,i%cols*w,Math.floor(i/cols)*h))))
 await writeFile(file,buf)
 return buf
}
const rightLift=await Promise.all(lower.slice(3).map(mirror))
const both=[...lower,...rightLift]
const lowerH=height-waist
const bottoms=await Promise.all(both.map(b=>png(sharp(b).extract(crop(0,0,width,lowerH)))))
await atlas(uppers,5,width,topH,'sprites/arms.png')
await atlas(bottoms,3,width,lowerH,'sprites/legs.png')
const join=async(a,l)=>png(blank(width,height).composite([place(l,0,waist),place(a,0,0)]))
const figures=[]
for(const l of bottoms.slice(0,6))for(const a of uppers)figures.push(await join(a,l))
await atlas(figures,5,width,height,'sisyphus.png')
// Mix the two sides independently. Blend through the center of the shirt and
// hair, avoiding a rigid split across the pencil strokes.
async function pairs(pics,rows,name,border,band) {
 const tiles=[],span=width-2*border
 const input=await Promise.all(pics.map(pic=>sharp(pic).extract(crop(border,0,span,rows)).raw().toBuffer()))
 for(let l=0;l<input.length;l++)for(let r=0;r<input.length;r++){
   const d=Buffer.from(input[l])
   const right=name==="legs"&&r>=3?await sharp(bottoms[r+3]).extract(crop(border,0,span,rows)).raw().toBuffer():input[r]
   for(let y=0;y<rows;y++){
     const mix=name==='legs'&&y>99?0:band
     const middle=span/2
     const start=4*(span*y+middle+mix)
     right.copy(d,start,start,4*span*(y+1))
     for(let x=middle-mix;x<middle+mix;x++){
       const n=4*(y*span+x)
       let t=(x-middle+mix)/(2*mix)
       t=t*t*(3-2*t)
       for(let c=0;c<4;c++)d[n+c]=Math.round(input[l][n+c]*(1-t)+right[n+c]*t)
     }
   }
   tiles.push(await png(raw(d,span,rows)))
 }
 await atlas(tiles,pics.length,span,rows,'sprites/'+name+'-independent.png')
 return tiles
}
const armPairs=await pairs(uppers,topH,'arms',0,15)
const legPairs=await pairs([ ...bottoms.slice(0,3),...bottoms.slice(3,6)],lowerH,'legs',160,0)
const mix=async (l,r,a,b)=>join(armPairs[l*5+r],await png(blank(width,lowerH).composite([place(legPairs[a*6+b],160,0)])))
const primary=await sharp('hades.png').raw().toBuffer()
const kickFrames=[await png(raw(primary,1024,1536))]
const flex=(a,b,t)=>Math.max(0,Math.min(1,(t-a)/(b-a)))
// Use the original stationary pixels outside the moving folds. The long
// transition runs across the lap, below the coat collar and behind the hands.
for(const name of ['reachRight','hook','drive','sweep']){
 const d=await sharp('sources/'+name+'.png').raw().toBuffer()
 for(let y=0;y<1536;y++)for(let x=0;x<1024;x++){
   const n=4*(y*1024+x)
   const top=flex(555,626,y),side=flex(230,365,x)+flex(895,977,y)
   const outer=flex(898,821,x)+flex(855,922,y)
   const fixed=1-flex(1385,1410,y)*(1-flex(290,328,x))
   const k=top*Math.min(1,side)*Math.min(1,outer)*fixed
   if(k<1)for(let c=0;c<4;c++)d[n+c]=Math.round(primary[n+c]*(1-k)+d[n+c]*k)
 }
 kickFrames.push(await png(raw(d,1024,1536)))
}
const scaled=(pic,w)=>png(sharp(pic).resize(w))
const kicks=await Promise.all(kickFrames.map(pic=>scaled(pic,768)))
await atlas(kicks,5,768,1152,'hades-kick.png')
await writeFile('hades-hook.png',kickFrames[2])
await writeFile('hades-kick-left.png',kickFrames[3])
const proof=async (pics,w,h,cols,bg,path)=>{
 const canvas=sharp({create:{width:w*cols,height:h*Math.ceil(pics.length/cols),channels:3,background:bg}})
 const tiles=await Promise.all(pics.map(async (pic,i)=>place(await scaled(pic,w),i%cols*w,Math.floor(i/cols)*h)))
 await canvas.composite(tiles).png().toFile(path)
}
await proof(kicks,300,450,5,'#342e39','previews/kick-preview.png')
const testMix=[await mix(0,4,2,5),await mix(3,1,3,1),await mix(4,2,4,2),await mix(1,3,0,3)]
await proof(testMix,320,608,4,'#352d36','previews/mixed-preview.png')
const row=[figures[0],figures[6],figures[12],figures[18],figures[24],figures[28]]
await proof(row,240,456,6,'#29242e','previews/poses-preview.png')
// Find the actual foot baseline, independent of faint paper grain.
async function floor(pic) {
 const {data,info}=await sharp(pic).extractChannel(3).raw().toBuffer({resolveWithObject:true})
 for(let n=data.length-1;n>=0;n--)if(data[n]>127)return Math.floor(n/info.width)+1
}
const feet=await Promise.all(bottoms.map(async b=>waist+await floor(b)))
const metadata={
 units:'pixels, top-left origin, +x right, +y down, zero-based indices',
 sisyphus:{file:'sisyphus.png',frame:[640,1216],columns:armLabels,rows:legLabels,waist:[320,664],groundY:feet.slice(0,6)},
 layers:{drawOrder:['legs','arms'],arms:{file:'sprites/arms.png',frame:[640,680],grid:[5,1],offset:[0,0],order:armLabels},
 legs:{file:'sprites/legs.png',frame:[640,552],grid:[3,3],offset:[0,664],order:[...legLabels,...legLabels.slice(3).map(s=>'right-'+s)],groundY:feet},
 independent:{rows:'screen left',columns:'screen right',arms:{file:'sprites/arms-independent.png',frame:[640,680],offset:[0,0],order:armLabels},legs:{file:'sprites/legs-independent.png',frame:[320,552],offset:[160,664],order:legLabels}}},
 hades:{file:'hades-kick.png',frame:[768,1152],grid:[5,1],foot:'anatomical left, screen right',origin:[384,1124],frames:[
 {name:'rest',ms:320},{name:'reach',ms:140,toe:[531,1004]},{name:'hook',ms:90,toe:[322,991]},{name:'drive',ms:85,toe:[137,976]},{name:'follow-through',ms:205,toe:[54,786]}],
 suggestedPlayback:[0,1,2,3,4,3,2,1,0],releaseAfter:'drive',impulseDirection:[-0.98,-0.2],rock:'stone.png',insert:'boot.png'}}
await writeFile('atlas.json',JSON.stringify(metadata,null,2)+'\n')
// Contact proof uses the actual alpha contour. The boulder and Sisyphus are
// separate assets so the runtime can decide when the hands lose contact.
const rock=await scaled('stone.png',780)
const rockMask=await sharp(rock).extractChannel(3).raw().toBuffer()
function rockRight(y){
 for(let x=779;x>=0;x--)if(rockMask[780*y+x]>120)return x
}
const actor=[await scaled(figures[14],348),await scaled(figures[13],348),await scaled(await mix(1,4,2,4),348),await scaled(await mix(0,3,2,3),348)]
const demo=[]
for(let i=0;i<4;i++){
 const tx=[711,427,183,-87][i],ty=[1333,1310,1294,1210][i]
 const bx=tx-rockRight(570)+20,by=ty-570
 const bg=sharp({create:{width:1900,height:1750,channels:3,background:'#312a34'}})
 const mounted=await png(bg.composite([place(kickFrames[i+1],810,50),place(rock,810+bx,50+by),place(actor[i],990,1065)]))
 demo.push(mounted)
}
await proof(demo,475,438,4,'#312a34','previews/contact-preview.png')
const scene=await png(sharp('path.png').composite([
 place(await scaled('stone.png',816),428,12),place(await scaled(figures[13],420),626,145)
]))
await writeFile('previews/climb.png',scene)
