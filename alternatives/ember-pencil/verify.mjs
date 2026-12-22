import sharp from 'sharp'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const files=[['sisyphus',5,6,640,1216],['sprites/arms',5,1,640,680],['sprites/legs',3,3,640,552],['sprites/arms-independent',5,5,640,680],['sprites/legs-independent',6,6,320,552],['hades-kick',5,1,768,1152],['hades',1,1,1024,1536],['hades-hook',1,1,1024,1536],['hades-kick-left',1,1,1024,1536]]
for(const [name,cols,rows,w,h] of files) {
 const {data,info}=await sharp(name+'.png').extractChannel(3).raw().toBuffer({resolveWithObject:true})
 assert.equal(info.width,w*cols)
 assert.equal(info.height,h*rows)
 const q=new Int32Array(w*h)
 let stray=0,edge=0,largest=0
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const tile=Buffer.alloc(w*h)
  for(let y=0;y<h;y++){
   const a=(j*h+y)*info.width+i*w
   data.copy(tile,y*w,a,a+w)
   if(tile[y*w]>100||tile[y*w+w-1]>100)edge++
   if(!name.includes('legs')&&(y===0||y===h-1)&&tile.subarray(y*w,y*w+w).some(n=>n>100))edge++
   if(name==='sisyphus' && y>=650 && y<678)assert(tile.subarray(y*w+250,y*w+390).every(n=>n>100),'open waist')
  }
  const sizes=[]
  for(let n=0;n<w*h;n++){
   if(tile[n]<100)continue
   q[0]=n;tile[n]=0
   let count=1
   for(let k=0;k<count;k++){
    const p=q[k]
    for(let yy=-w;yy<=w;yy+=w)for(let dx=-1;dx<=1;dx++){
      const t=p+yy+dx
      if(tile[t]>=100){q[count++]=t;tile[t]=0}
    }
   }
   sizes.push(count)
  }
  sizes.sort((a,b)=>b-a)
  assert(sizes[0]>5000)
  largest=Math.max(largest,sizes[1]||0)
  if(sizes[1]>50)stray++
 }
 console.log(name,cols*rows,'frames, edge contacts',edge,'detached regions > 50px',stray,'max satellite area',largest)
 assert(!edge && !stray)
}
const {data}=await sharp('hades-kick.png').raw().toBuffer({resolveWithObject:true})
for(let j=0;j<405;j++){
 const start=j*3840*4
 for(let k=1;k<5;k++)assert(data.subarray(start,start+3072).equals(data.subarray(start+3072*k,start+3072*(k+1))))
}
console.log('Stationary crown, face, and shoulders verified across all five poses.')
