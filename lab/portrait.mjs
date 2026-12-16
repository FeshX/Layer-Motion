// Guided integration check for the bundled portrait. Geometry and color tests are sample-specific.
import fs from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {buildParts,detectLayout} from '../third_party_local/lobe/src/core/segmentation.ts';
import {createLayerSetMeasurer,generateIkiFromLayerSet,parseLayerRoles} from '@ikijs/editor';
import {landParts} from '@ikijs/engine';
import {parseIkiModel} from '@ikijs/format';
import {decodePng,encodePng} from '../third_party_local/rigby-0.6.2/src/mcp/png.js';
import {Skeleton,makeSlot,makeAttachment,makeBone} from '../third_party_local/rigby-0.6.2/src/core/model.js';
import {transform} from '../third_party_local/rigby-0.6.2/src/core/math.js';
import {Animation,setKey} from '../third_party_local/rigby-0.6.2/src/core/animation.js';
import {workfileBytes,exportWithAtlas} from '../third_party_local/rigby-0.6.2/src/cli/project.js';

const [file, guideFile, directory] = process.argv.slice(2);
if (!file || !guideFile) throw new Error('node portrait.mjs input.png guide.json [new-output-directory]');
const guide=JSON.parse(fs.readFileSync(guideFile,'utf8'));
const bytes=fs.readFileSync(file), src=decodePng(bytes);
const {width:W,height:H,data:pix}=src, N=W*H;
assert.deepEqual([W,H],guide.size);
const runs=join(import.meta.dirname,'output');
fs.mkdirSync(runs,{recursive:true});
const out=directory ? resolve(directory) : fs.mkdtempSync(join(runs,'anger-'));
if (directory) {
  if (fs.existsSync(out) && fs.readdirSync(out).length) throw new Error('Choose a new or empty output directory');
  fs.mkdirSync(out,{recursive:true});
}
console.log('Output:',out);
const save=(p,x)=>fs.writeFileSync(join(out,p),x);
const report={sha256:createHash('sha256').update(bytes).digest('hex'),size:[W,H]};
const auto=detectLayout(src);
report.auto=auto;
if(auto){
  const {parts}=buildParts(src,auto);
  report.raw=parts.map(({id,x,y,image})=>[id,x,y,image.width,image.height]);
  const [x,y,w,h]=guide.faceBox;
  const a=auto.face;
  const area=Math.max(0,Math.min(a.x+a.w,x+w)-Math.max(a.x,x))*Math.max(0,Math.min(a.y+a.h,y+h)-Math.max(a.y,y));
  report.faceIoU=area/(a.w*a.h+w*h-area);
}
console.log('Automatic',auto,'IoU',report.faceIoU);
save('baseline.json',JSON.stringify(report,null,2));
const mask=()=>new Uint8Array(N);
function polygon(vertices){
  const m=mask();
  for(let y=0;y<H;y++){
    const xs=[];
    for(let i=0;i<vertices.length;i++){
      const [a,b]=vertices[i],[u,v]=vertices[(i+1)%vertices.length];
      if((y<b)!=(y<v))xs.push(Math.round(a+(u-a)*(y-b)/(v-b)));
    }
    xs.sort((a,b)=>a-b);
    for(let i=0;i<xs.length;i+=2)m.fill(1,y*W+xs[i],y*W+xs[i+1]);
  }
  return m;
}
const gates=Object.fromEntries(Object.entries(guide.shapes).map(([id,points])=>[id,polygon(points)]));
const blank=()=>new Uint8Array(N*4);
const layers={stage:pix.slice(),ribbon:blank(),body:blank(),face:blank(),eye_L:blank(),eye_R:blank(),mouth:blank(),anger:blank()};
const actor=mask(),features=mask(),front=mask(),bodyJoin=mask();
const ground=mask();
// Grow neutral background only from outside the character, not the whites of eyes.
const candidates=mask(), queue=new Int32Array(N);
let start=0,end=0;
for(let i=0;i<N;i++){
  const r=pix[4*i],g=pix[4*i+1],b=pix[4*i+2];
  if(Math.max(r,g,b)-Math.min(r,g,b)<16 && r>140 && r<194){
    candidates[i]=1;
    if(!gates.head[i]&&!gates.body[i]){ground[i]=1;queue[end++]=i;}
  }
}
while(start<end){
  const i=queue[start++];
  for(const j of [i-1,i+1,i-W,i+W])if(!ground[j]&&candidates[j]){queue[end++]=j;ground[j]=1;}
}
function copy(dst,src,i,j=i){const d=i*4,s=j*4;for(let k=0;k<4;k++)dst[d+k]=src[s+k];}
for(let i=0;i<N;i++){
  const [r,g,b]=[pix[i*4],pix[i*4+1],pix[i*4+2]];
  const symbol=r>138&&g<64&&b<72&&r>g*3&&r>b*2.5;
  const bg=ground[i];
  let name;
  if(gates.anger[i]&&symbol)name='anger';
  else if(gates.ribbon[i]&&r-g>32&&r>164&&g>=b-12&&i%W<799)name='ribbon';
  else if(gates.head[i]&&!bg)name='face';
  else if(gates.body[i]&&!bg)name='body';
  else continue;
  if(name==='face'){
    if(gates.body[i])bodyJoin[i]=1;
    for(const id of ['eye_R','eye_L','mouth'])if(gates[id][i]){features[i]=1;name=id;break;}
  }
  if(name==='anger' && gates.head[i]) front[i]=1;
  actor[i]=1;
  copy(layers[name],pix,i);
}
// Fill hidden texture margins with neighbouring pixels, progressively diffusing.
function extend(data,holes,seed,limit=70){
  const d=new Int16Array(N).fill(-1),q=new Int32Array(N);
  let lo=0,hi=0;
  for(let i=0;i<N;i++)if(!holes[i]&&data[i*4+3]&&seed(i)){
    d[i]=0;
    if(holes[i-1]||holes[i+1]||holes[i-W]||holes[i+W])q[hi++]=i;
  }
  while(lo<hi){
    const p=q[lo++];
    if(d[p]>=limit)continue;
    for(const i of [p-W,p+W,p-1,p+1]){
      if(!holes[i]||d[i]>=0||Math.abs(i%W-p%W)>1)continue;
      d[i]=d[p]+1;
      q[hi++]=i;
      let r=0,g=0,b=0,n=0;
      for(const j of [i-1,i+1,i-W,i+W,i-W-1,i-W+1,i+W-1,i+W+1]){
        if(d[j]>=0&&d[j]<d[i]){r+=data[4*j];g+=data[4*j+1];b+=data[4*j+2];n++;}
      }
      data[4*i]=Math.round(r/n);data[4*i+1]=Math.round(g/n);data[4*i+2]=Math.round(b/n);data[4*i+3]=255;
    }
  }
}
// Exclude antialiased silhouette fringe when sampling the hidden background.
let expanded=actor.slice();
for(let k=0;k<3;k++){
  const before=expanded.slice();
  for(let i=0;i<N;i++)if(before[i])
    for(const j of [i-1,i+1,i-W,i+W])expanded[j]=1;
}
extend(layers.stage,expanded,i=>Math.abs(pix[i*4]-pix[i*4+1])<17&&pix[i*4]<191,Math.max(W,H));
for(let i=0;i<N;i++)if(expanded[i]&&!actor[i])copy(layers.stage,pix,i);
extend(layers.face,features,i=>pix[i*4]>220&&pix[i*4+1]>176&&pix[i*4+1]<229);
extend(layers.face,front,i=>true);
extend(layers.body,bodyJoin,i=>true,25);
const size={width:W,height:H}, measures=createLayerSetMeasurer(size);
const ids=['body','face','eye_L','eye_R','mouth'];
const crops={},pngs=new Map();
for(const {role,fileName} of parseLayerRoles(ids.map(n=>n+'.png'))){
  const m=measures.add({role,fileName,rgba:layers[role]});
  assert.ok(m,role);
  crops[role]=m.bbox;
}
for(const [id,data] of Object.entries(layers)){
  if(!crops[id]){
    let x=W,y=H,x1=-1,y1=-1;
    for(let i=0;i<N;i++)if(data[i*4+3]){
      x=Math.min(x,i%W);y=Math.min(y,Math.floor(i/W));
      x1=Math.max(x1,i%W);y1=Math.max(y1,Math.floor(i/W));
    }
    assert.ok(x1>=0,id);
    crops[id]={x,y,w:x1-x+1,h:y1-y+1};
  }
  const {x,y,w,h}=crops[id];
  const buf=new Uint8Array(w*h*4);
  for(let row=0;row<h;row++){
    const s=((row+y)*W+x)*4;
    buf.set(data.subarray(s,s+w*4),row*w*4);
  }
  const png=encodePng({width:w,height:h,data:buf});
  pngs.set(id,png);
  fs.mkdirSync(join(out,'parts'),{recursive:true});
  save('parts/'+id+'.png',png);
}
report.crops=crops;
save('parts/layout.json',JSON.stringify(crops,null,2));
const {layers:parts,turnOptions}=measures.finish();
const model=generateIkiFromLayerSet(parts,size,turnOptions);
// A head including swept hair exceeds Iki's chin/ear islands. Resample the
// learned keyform offsets on a full rectangular support in texture space.
function fullCoverage(part,cols,rows) {
  const prev=part.mesh;
  const mesh={vertices:[],indices:[],uvs:[]};
  const weights=[];
  for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
    const u=x/cols,v=y/rows,here=y*(cols+1)+x;
    mesh.vertices.push(u-.5,.5-v);
    mesh.uvs.push(u,v);
    if(x&&y)mesh.indices.push(here-1,here,here-cols-2,here-cols-2,here,here-cols-1);
    const nearest=[];
    for(let j=0;j<prev.uvs.length;j+=2){
      const d=(u-prev.uvs[j])**2+(v-prev.uvs[j+1])**2;
      nearest.push({j,d});
    }
    const points=nearest.sort((a,b)=>a.d-b.d).slice(0,6);
    const total=points.reduce((s,p)=>s+1/(p.d+0.0001),0);
    weights.push(points.map(p=>[p.j,1/(p.d+0.0001)/total]));
  }
  for(const warp of part.warps)for(const form of warp.keyforms){
    const old=form.offsets;
    form.offsets=weights.flatMap(group=>[0,1].map(k=>group.reduce((s,[j,w])=>s+w*old[j+k],0)));
  }
  part.mesh=mesh;
}
const columns=26,rows=21;
fullCoverage(model.parts.find(p=>p.id==='face'),columns,rows);
model.textures=[];
for(const p of model.parts){
  const index=model.textures.push({source:'data:image/png;base64,'+Buffer.from(pngs.get(p.id)).toString('base64')})-1;
  p.texture={index,uv:{x:0,y:0,width:1,height:1}};
}
parseIkiModel(model);
save('portrait.iki',JSON.stringify(model));
console.log(crops,model.parts.map(p=>[p.id,p.mesh.vertices.length/2]));
const base=landParts(model,{},ids);
const seconds=4;
const times=Array.from({length:61},(_,i)=>Number((i*seconds/60).toFixed(5)));
const bell=(t,c,s)=>Math.exp(-(((t-c)/s)**2));
function motion(t){
  const k=Math.sin(t*Math.PI/seconds)**0.5;
  const punch=bell(t,0.65,0.16)+0.45*bell(t,2.7,0.15);
  return {
    yaw:k*(-14*bell(t,1.28,0.64)+12*bell(t,2.84,0.55)),
    lift:0.5-0.5*Math.cos(4*Math.PI*t/seconds),
    tilt:k*(4.2*bell(t,0.38,0.28)-6.2*bell(t,0.84,0.34)+3.5*bell(t,2.31,0.41)-3.6*bell(t,2.91,0.31)),
    blink:bell(t,0.66666,0.058)+bell(t,2.53333,0.058),
    pulse:k*(0.41*punch-0.12*bell(t,0.4,0.13)+0.09*bell(t,0.96,0.11)),
    sway:Math.sin(t*2*Math.PI/seconds)*k,
    wave:k*Math.sin(t*4*Math.PI/seconds),
  };
}
function build(mode) {
  const doc=new Skeleton();doc.name=mode;
  const clip=new Animation(mode==='puppet'?'glare':'parallax',seconds);
  const bones={root:[0,W/2,H/2]};
  function add(name,parent,x,y,angle=0) {
    const [idx,a,b]=bones[parent];
    doc.bones.push(makeBone(name,idx,transform(x-a,b-y,angle),32));
    bones[name]=[doc.bones.length-1,x,y,angle];
  }
  const meshMode=mode==='turn';
  add('torso','root',...guide.waist);
  add('neck','torso',...guide.pivot);
  add('emote','neck',1066,254);
  add('arc','root',619,480);
  function keys(b,t,rotation,dx,dy,sx=1,sy=1){
    const tl=clip.boneTimelineMut(bones[b][0]);
    setKey(tl.rotate,t,rotation);
    setKey(tl.translate,t,[dx,dy]);
    setKey(tl.scale,t,[sx,sy]);
  }
  const frames=times.map(t=>{
    const m=motion(t);
    const lean=m.sway*(meshMode?0.42:1.8);
    keys('torso',t,lean,m.sway*2,-4.3*Math.abs(lean),1,1+(meshMode?0:0.011)*m.lift);
    keys('neck',t,m.tilt*(meshMode?0.58:1.3),0,-1.4*Math.abs(m.tilt)/4);
    keys('emote',t,14*m.pulse,m.yaw*0.63,m.lift*3+15*m.pulse,1+m.pulse,1+m.pulse);
    keys('arc',t,m.sway*0.35,m.wave*1.8,m.sway,1+0.005*m.wave,1+0.009*m.wave);
    return landParts(model,{ParamAngleX:m.yaw,ParamBreath:m.lift},ids);
  });
  const boneById={stage:'root',body:'torso',face:'neck',mouth:'neck',eye_R:'neck',eye_L:'neck',ribbon:'arc',anger:'emote'};
  for (const [id,bone] of Object.entries(boneById)){
    const {x,y,w,h}=crops[id];
    const [boneIndex,bx,by]=bones[bone];
    doc.images.push({name:id,path:null,width:w,height:h});
    const eye=id.startsWith('eye_');
    const theta=(id==='eye_L'?guide.angle:guide.angle+5)*Math.PI/180;
    const ax=x+w/2,ay=y+h/2;
    if (!meshMode || !ids.includes(id)){
      if(eye){
        add(id,'neck',ax,ay,theta*180/Math.PI);
        for(const t of times)keys(id,t,0,0,-3*motion(t).blink,1,1-0.84*motion(t).blink);
        doc.slots.push(makeSlot(id,bones[id][0],makeAttachment(id,id,transform(0,0,-theta*180/Math.PI),w,h)));
      }else doc.slots.push(makeSlot(id,boneIndex,makeAttachment(id,id,transform(ax-bx,by-ay),w,h)));
      continue;
    }
    const mesh=model.parts.find(p=>p.id===id).mesh;
    const v=base.get(id);
    const vertices=Array.from(v,(p,j)=>p+(j%2?by-H/2:W/2-bx));
    const slot=doc.slots.length;
    doc.slots.push(makeSlot(id,boneIndex,{
      type:'mesh', name:id, image:id, width:w, height:h,color:[1,1,1,1],
      vertices,uvs:mesh.uvs,triangles:mesh.indices,hull:0,edges:null,weights:null
    }));
    const keyframes=[];
    for(let k=0;k<times.length;k++){
      const m=motion(times[k]);
      const delta=Array.from(frames[k].get(id),(p,j)=>p-v[j]);
      for(let j=0;j<v.length;j+=2){
        const px=v[j]+W/2,py=H/2-v[j+1];
        if(eye){
          const f=crops.face;
          const nearest=2*(Math.round((py-f.y)*rows/f.h)*(columns+1)+Math.round((px-f.x)*columns/f.w));
          const carry=frames[k].get('face')[nearest]-base.get('face')[nearest];
          delta[j]=carry*0.72+delta[j]*0.28;
          // Close along the tilted eyelid instead of flattening it horizontally.
          const n=-(px-ax)*Math.sin(theta)+(ay-py)*Math.cos(theta);
          const shift=m.blink*(-0.86*n-3);
          delta[j]-=Math.sin(theta)*shift;
          delta[j+1]+=Math.cos(theta)*shift;
        }
        if(id==='face'){
          const loose=Math.max(0,Math.min(1,(904-px)/154))*Math.min(1,Math.max(0,(py-207)/193));
          delta[j]+=loose*(m.wave*9-2*m.pulse);
          delta[j+1]+=loose*(m.wave*13+m.sway*9);
        }
        if(id==='body'&&py>895){
          const s=Math.max(0,(H-py)/(H-895));
          delta[j]*=s;delta[j+1]*=s;
        }
      }
      setKey(keyframes,times[k],{offset:0,vertices:delta});
    }
    clip.deform.push({skin:null,slot,attachment:id,keys:keyframes});
  }
  doc.animations.push(clip);
  return doc;
}
save('times.json',JSON.stringify(times));
for(const mode of ['puppet','turn']){
  const doc=build(mode);
  const project=join(out,mode+'.rigby');
  fs.writeFileSync(project,workfileBytes(doc,pngs));
  const cli=join(import.meta.dirname,'../third_party_local/rigby-0.6.2/bin/rigby.js');
  const check=JSON.parse(execFileSync(process.execPath,[cli,'validate',project,'--json']));
  assert.ok(check.valid && check.checks.jsonRoundTrip==='ok');
  const result=await exportWithAtlas(project,join(out,mode+'.json'));
  assert.equal(result.missingImages.length,0);
  report[mode]={checks:check.checks,info:result.atlasSize,images:doc.images.length};
}
execFileSync('dotnet',['run','--project',join(import.meta.dirname,'dotnet','Check.csproj'),'--',out],{stdio:'inherit'});
for(const mode of ['puppet','turn']){
  const poses=JSON.parse(fs.readFileSync(join(out,mode+'.frames.json'),'utf8'));
  assert.equal(poses.length,times.length);
  for(const frame of poses){
    assert.equal(Object.keys(frame).length,8);
    for(const v of Object.values(frame))assert.ok(v.every(Number.isFinite));
    assert.deepEqual(frame.stage,poses[0].stage);
  }
  const dist=(a,b)=>Math.max(...a.map((v,j)=>Math.abs(v-b[j])));
  const loop=Math.max(...Object.keys(layers).map(id=>dist(poses.at(-1)[id],poses[0][id])));
  const motionRange=Math.max(...poses.map(frame=>dist(frame.face,poses[0].face)));
  console.log(mode,{loop,motionRange});
  assert.ok(loop<0.001 && motionRange>3);
  Object.assign(report[mode],{loop,motionRange,poseCount:poses.length});
}
save('check.json',JSON.stringify(report,null,2));
