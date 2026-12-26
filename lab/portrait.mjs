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
import {grid, progress, strandMotion, environmentMotion} from './wind.mjs';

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
const onRibbon=(x,y)=>x<576||x>680||y<497;
const redEdge=(r,g,b)=>r>157&&g<114&&b<122&&r-g>86&&b-g<12;
for(let i=0;i<N;i++){
  const [r,g,b]=[pix[i*4],pix[i*4+1],pix[i*4+2]];
  const x=i%W,y=Math.floor(i/W);
  const symbol=r>143&&g<66&&b<77&&r>g*3&&r>b*2.3;
  const arc=onRibbon(x,y);
  const bg=ground[i];
  let name;
  if(gates.anger[i]&&symbol&&(x<1117||y>233)&&!(y>306&&x<1035))name='anger';
  else if(gates.ribbon[i]&&arc&&x<799&&(redEdge(r,g,b)||(!gates.head[i]&&r-g>20&&r>155)))name='ribbon';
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
// Remove the soft outline of the old silhouette before extending the plate.
let expanded=actor.slice();
for(let k=0;k<3;k++){
  const before=expanded.slice();
  for(let i=0;i<N;i++)if(before[i])
    for(const j of [i-1,i+1,i-W,i+W])expanded[j]=1;
}
extend(layers.stage,expanded,i=>Math.abs(pix[i*4]-pix[i*4+1])<17&&pix[i*4]<191,Math.max(W,H));
for(let i=0;i<N;i++)if(expanded[i]&&!actor[i]){
  // Lift faint outlines with their parent instead of leaving a stationary
  // drawing of the former edge on the clean plate.
  const x=i%W, y=Math.floor(i/W);
  const r=pix[4*i],g=pix[4*i+1];
  if(gates.ribbon[i]&&r-g>9&&r>151&&x<799&&onRibbon(x,y)&&!gates.head[i])copy(layers.ribbon,pix,i);
  else if(gates.anger[i]&&r-g>55&&r>100&&g<93&&x>1000&&(x<1117||y>233)&&!(y>306&&x<1035))copy(layers.anger,pix,i);
  else if(ground[i]&&r<163&&gates.head[i])copy(layers.face,pix,i);
  else if(ground[i]&&r<163&&gates.body[i])copy(layers.body,pix,i);
  else copy(layers.stage,pix,i);
}
// Extend the facets and neutral paper across formerly occluded regions.
// The sampled paper swatch lies entirely inside the clear centre of the ring.
function fillShape(layer,points,sx,sy,sw=1,sh=1){
  const region=polygon(points);
  for(let i=0;i<N;i++)if(region[i])
    copy(layer,pix,i,(sy+Math.floor(i/W)%sh)*W+sx+(i%W)%sw);
}
const plate=layers.stage;
const paper=[[716,360],[924,301],[1046,425],[1037,543],[1079,738],[1204,790],
  [1153,893],[1161,936],[1236,1086],[716,1086],[726,1006],[745,928],[730,857],[814,686],[692,535]];
const paperMask=polygon(paper);
for(let i=0;i<N;i++){
  const x=i%W,y=Math.floor(i/W);
  if((paperMask[i]&&(expanded[i]||gates.body[i]||gates.head[i]||ground[i]))||
    (expanded[i]&&x>414&&y>437&&x<773&&y<531&&onRibbon(x,y)))
    copy(plate,pix,i,(635+y%116)*W+493+(x%128));
}
fillShape(plate,[[743,333],[807,250],[889,223],[914,232],[988,181],[1018,338],[886,357],[760,382],[725,364]],790,270);
fillShape(plate,[[705,345],[753,370],[818,342],[891,285],[816,350],[757,383],[706,353]],734,367);
fillShape(plate,[[869,224],[944,194],[966,180],[1044,168],[1117,180],[1117,235],[1146,247],
  [1176,355],[1135,415],[1096,477],[1042,464],[1025,324],[934,299],[896,258]],1169,259);
fillShape(plate,[[960,186],[995,160],[1028,166],[1088,211],[1066,232],[1001,221]],967,175);
fillShape(plate,[[987,165],[1023,162],[1092,189],[1114,228],[1156,239],[1152,308],
  [1070,402],[1034,300],[995,276],[945,197]],1169,259);
fillShape(plate,[[1060,411],[1108,357],[1148,387],[1126,416],[1162,440],[1167,481],[1106,535],
  [1064,519],[997,495],[1009,450]],1225,450);
fillShape(plate,[[975,476],[1006,428],[1113,390],[1150,360],[1127,411],[1087,449],[1076,492],
  [1072,564],[1138,609],[1172,630],[1140,668],[1190,667],[1237,730],[1251,740],[1176,785],[1040,739],[1018,558]],1175,514);
fillShape(plate,[[1041,503],[1061,443],[1110,421],[1159,453],[1161,484],[1094,531]],1107,480);
fillShape(plate,[[1147,691],[1215,687],[1199,708],[1163,749],[1127,745]],1236,692);
fillShape(plate,[[358,344],[381,313],[388,316],[395,365],[410,387],[395,401],[370,412]],422,320);
fillShape(plate,[[379,407],[395,391],[427,381],[431,392],[401,402],[380,418]],377,416);
// Clear remaining bright contours left by the symbol and the ribbon at their cut.
for(let i=0;i<N;i++)if(expanded[i]){
  const x=i%W,y=Math.floor(i/W);
  if(x>995&&x<1118&&y>174&&y<341&&plate[i*4]-plate[i*4+1]>49)copy(plate,pix,i,259*W+1169);
  if(x>395&&x<430&&y>=403&&y<465)copy(plate,pix,i,710*W+550);
}
// The lower lash must close on clean skin, never on a second ghost pupil.
for(let i=0;i<N;i++)if(features[i])copy(layers.face,pix,i,378*W+995+(i%9));
extend(layers.face,front,i=>true);
extend(layers.body,bodyJoin,i=>true,25);
// Where the arc crosses a thin lock, rebuild the missing lock behind it.
const veil=polygon([[742,426],[763,390],[790,356],[800,350],[798,382],[777,402],[764,433],[743,450]]);
for(let i=0;i<N;i++)if(layers.ribbon[4*i+3]&&veil[i])
  copy(layers.face,pix,i,250*W+940);
const strands=guide.strands;
assert.ok(strands?.hair_wisp && strands?.hair_nape && strands?.hair_bang,
  'Use the current guide.json with marked strands for this portrait');
const hairIds=Object.keys(strands);
const intact=layers.face.slice(), taken=mask();
const under=polygon([[795,345],[837,296],[886,264],[921,260],[920,398],[902,444],
  [887,453],[900,465],[884,456],[870,429],[846,415],[832,451],[827,436],[831,406],[799,416],[779,420]]);
for(const [name,lock] of Object.entries(strands)){
  const area=polygon(lock.outline), data=layers[name]=blank();
  for(let i=0;i<N;i++){
    if(!area[i]||!intact[4*i+3]||features[i]||taken[i])continue;
    const x=i%W,y=Math.floor(i/W),s=progress(lock,x,y);
    if(lock.behind==='skin' && intact[4*i+1]>132)continue;
    if(name==='hair_sweep' && (intact[4*i+1]>91||y>365))continue;
    if(name==='hair_nape' && intact[4*i+1]>91)continue;
    if(name==='hair_wisp' && x<768 && y<392 && intact[4*i+1]>80)continue;
    taken[i]=1;
    copy(data,intact,i);
    // Leave a fixed overlap at each root. Reconstruct the surface underneath
    // only where a different lock or the face actually continues.
    if(s<=.035)continue;
    if(lock.behind==='skin'&&s>.3)copy(layers.face,pix,i,380*W+1000+(i%10));
    else if(s<.2)copy(layers.face,pix,i,250*W+940+(i%6));
    else if(under[i]||(name==='hair_nape'&&x<1123&&y<392)||lock.behind==='skin')
      copy(layers.face,pix,i,405*W+906+(i%6));
    else layers.face[4*i+3]=0;
  }
}
// Keep the parts of the plate outside the matte exactly as drawn. Grey slivers
// in the original gaps are scenery, not part of the moving silhouette.
const allLayers=Object.values(layers).slice(1);
const headRock=polygon([[746,362],[779,301],[851,248],[922,195],[945,195],[883,243],[823,288],[799,321],[791,357],[765,388]]);
const fringe=polygon([[738,382],[803,341],[814,369],[774,434],[750,462],[728,444]]);
const ear=polygon([[1120,289],[1177,350],[1162,393],[1135,416],[1096,433],[1085,420],[1116,393],[1114,355]]);
for(let i=0;i<N;i++){
  const x=i%W,y=Math.floor(i/W);
  const r=pix[4*i],g=pix[4*i+1],b=pix[4*i+2];
  const onActor=allLayers.some(layer=>layer[i*4+3]);
  if(!onActor)copy(plate,pix,i);
  if((headRock[i]||fringe[i]||ear[i]||(x<906&&y>413&&y<503))&&gates.head[i]&&g>74&&
     g<176&&Math.abs(r-g)<16){
    layers.face[i*4+3]=0;
    for(const id of hairIds)layers[id][i*4+3]=0;
  }
  if(!expanded[i])continue;
  if(y>=381&&y<505&&x>720&&x<905)
    copy(plate,pix,i,(635+y%116)*W+493+(x%128));
  if(ear[i]&&gates.head[i])copy(plate,pix,i,259*W+1169);
  if(gates.anger[i]&&x<1118&&r-g>18)copy(plate,pix,i,259*W+1169);
  if(gates.anger[i]&&front[i]&&x<1112&&y<333&&x>1019)
    copy(layers.face,pix,i,250*W+940);
  if(gates.anger[i]&&layers.face[4*i+3]&&r>155&&r-g>87&&b-g<15&&!features[i]&&x<1118&&!(y>306&&x<1035))
    copy(layers.face,pix,i,250*W+940);
  if(y>419&&y<466&&x>730&&x<777&&r>172&&g<77&&b-g<12&&layers.face[4*i+3])
    layers.face[4*i+3]=0;
  if(fringe[i]&&x<783&&y<400&&g<74&&r<89)
    layers.face[4*i+3]=0;
  if(y>=408&&y<480&&x<897&&x>758&&layers.face[4*i+3]&&g>60)
    layers.face[4*i+3]=0;
  if(gates.head[i]&&y<371&&x<794&&g>69&&r-g<18)layers.face[i*4+3]=0;
}
// Paint through the two locks that sweep over the cheek and the brow.
const cheek=polygon([[1038,346],[1058,358],[1062,377],[1041,401],[1015,415],[1014,385],[1032,369]]);
const forehead=polygon([[926,326],[944,342],[959,323],[966,349],[977,367],[948,360]]);
const hairShadow=polygon([[780,383],[801,363],[858,342],[879,340],[906,353],[915,408],
  [899,439],[892,425],[884,460],[872,431],[858,441],[844,453],[850,430],[830,418],[821,410],[818,436],[807,419],[799,385]]);
const paperEdge=polygon([[1166,816],[1229,753],[1235,826],[1160,875],[1155,902],[1135,900]]);
const backEdge=polygon([[1071,412],[1112,353],[1177,342],[1154,381],[1126,416],[1072,444]]);
for(let i=0;i<N;i++){
  const x=i%W,y=Math.floor(i/W);
  if(cheek[i]||forehead[i]||(x>=1011&&x<1036&&y>313&&y<340)){
    if(cheek[i]||layers.hair_bang[4*i+3]||features[i]||pix[4*i+1]>118)
      copy(layers.face,pix,i,377*W+999);
  }
  if(hairShadow[i]&&(!layers.face[i*4+3]||layers.face[4*i+1]>82))copy(layers.face,pix,i,405*W+906);
  if(paperEdge[i])copy(plate,pix,i,(635+y%116)*W+493+(x%128));
  if(backEdge[i]||(x>=1058&&x<=1154&&y>=177&&y<=318&&pix[4*i]-pix[4*i+1]>16
      &&(x<1118||y>248||gates.anger[i]&&y<194)))
    copy(plate,pix,i,259*W+1169);
  if(gates.anger[i]&&x<1118&&pix[4*i]-pix[4*i+1]>16)copy(plate,pix,i,259*W+1169);
  if(x>=379&&x<=393&&y>=310&&y<390&&pix[4*i]-pix[4*i+1]>8)
    copy(plate,pix,i,320*W+422);
  if(x>403&&x<560&&y>422&&y<531&&pix[4*i]-pix[4*i+1]>5)
    copy(plate,pix,i,710*W+550);
  if(layers.hair_wisp[4*i+3]&&y>440&&x<754&&pix[4*i+1]>75)
    layers.hair_wisp[4*i+3]=0;
  if(layers.face[4*i+3]&&x<847&&y<370&&pix[4*i+1]>74&&pix[4*i]-pix[4*i+1]<20)
    layers.face[4*i+3]=0;
  if(layers.face[4*i+3]&&x>1065&&y>373&&y<441&&pix[4*i+1]>77&&pix[4*i+1]<173)
    layers.face[4*i+3]=0;
}
// The red stroke originally covered the end of the flyaway. Trace its
// silhouette and ink edge through that occlusion before the two move apart.
const flyaway=polygon([[739,451],[738,436],[740,426],[745,414],[757,395],[777,372],
  [795,348],[817,342],[795,383],[779,405],[762,426],[749,438]]);
const lockInk=polygon([[739,450],[741,433],[746,418],[763,391],[787,365],[764,407],[751,425],[745,441]]);
const cleanPaper=polygon([[740,387],[781,394],[810,455],[880,435],[892,443],[894,464],[853,495],[741,513]]);
for(let i=0;i<N;i++){
  const x=i%W, y=Math.floor(i/W);
  if(cleanPaper[i])copy(plate,pix,i,(635+y%116)*W+493+(x%128));
  if(layers.hair_wisp){
    if(y>=390&&!flyaway[i])layers.hair_wisp[i*4+3]=0;
    if(flyaway[i]&&y>=390){
      const edge=!flyaway[i-1]||!flyaway[i-2]||!flyaway[i+1]||!flyaway[i+W];
      if(edge||(!layers.hair_wisp[i*4+3]||layers.ribbon[4*i+3]||pix[4*i+1]>84))
        copy(layers.hair_wisp,pix,i,(edge?405*W+906:250*W+940));
      if(lockInk[i]&&x>773-.68*(y-390)&&x<777-.73*(y-390))
        copy(layers.hair_wisp,pix,i,405*W+906);
    }
  }
  if(gates.head[i]&&x<903&&y>405&&layers.face[i*4+3]){
    if(y>463||(y>439&&x<854&&x<815+(y-438)*.67)||x<797||
       (pix[i*4+1]>78&&pix[i*4+1]<192))layers.face[i*4+3]=0;
    else if(layers.face[i*4]-layers.face[i*4+1]>28)
      copy(layers.face,pix,i,405*W+906);
  }
  if(ear[i]&&layers.hair_nape&&layers.hair_nape[4*i+3]&&pix[i*4+1]>74)
    layers.hair_nape[4*i+3]=0;
  if(x>745&&x<788&&y>330&&y<380&&pix[i*4]-pix[i*4+1]<20&&gates.head[i])
    layers.face[i*4+3]=0;
}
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
const fps=30;
const times=Array.from({length:seconds*fps+1},(_,i)=>Number((i/fps).toFixed(6)));
const scenery={stage:[26,20],ribbon:[14,5]};
const hairGrid=[5,9];
const bell=(t,c,s)=>Math.exp(-(((t-c)/s)**2));
function motion(t){
  const k=Math.sin(t*Math.PI/seconds)**0.5;
  const punch=bell(t,0.65,0.16)+0.45*bell(t,2.7,0.15);
  return {
    yaw:k*(-19*bell(t,1.28,0.64)+16*bell(t,2.84,0.55)),
    lift:0.5-0.5*Math.cos(4*Math.PI*t/seconds),
    tilt:k*(4.2*bell(t,0.38,0.28)-6.2*bell(t,0.84,0.34)+3.5*bell(t,2.31,0.41)-3.6*bell(t,2.91,0.31)),
    blink:bell(t,0.66666,0.055)+bell(t,2.53333,0.054),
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
  for(const id of hairIds)add(id,'neck',...strands[id].root);
  function keys(b,t,rotation,dx,dy,sx=1,sy=1){
    const tl=clip.boneTimelineMut(bones[b][0]);
    setKey(tl.rotate,t,rotation);
    setKey(tl.translate,t,[dx,dy]);
    setKey(tl.scale,t,[sx,sy]);
  }
  const frames=times.map(t=>{
    const m=motion(t);
    const lean=m.sway*(meshMode?1.6:2.65)+m.wave*.48;
    keys('torso',t,lean,-m.sway*4,-4.45*Math.abs(lean),1,1+(meshMode?.008:.014)*m.lift);
    keys('neck',t,m.tilt*(meshMode?.96:1.4),m.wave*2,-1.6*Math.abs(m.tilt)/4);
    keys('emote',t,16*m.pulse,m.yaw*0.48,m.lift*3+14*m.pulse,1+m.pulse,1+m.pulse);
    return landParts(model,{ParamAngleX:m.yaw,ParamBreath:m.lift},ids);
  });
  const boneById={stage:'root',body:'torso',face:'neck',mouth:'neck',eye_R:'neck',eye_L:'neck',
    ...Object.fromEntries(hairIds.map(id=>[id,id])),ribbon:'root',anger:'emote'};
  // Sample the same face warp at the point under each hair root. Independent
  // wind is added afterwards in head space so the strands follow the skull.
  function headWarp(k,x,y){
    if(!meshMode)return [0,0];
    const f=crops.face, u=Math.max(0,Math.min(columns,(x-f.x)*columns/f.w));
    const v=Math.max(0,Math.min(rows,(y-f.y)*rows/f.h));
    const ix=Math.min(columns-1,Math.floor(u)),iy=Math.min(rows-1,Math.floor(v));
    const dx=u-ix,dy=v-iy,j=2*(iy*(columns+1)+ix);
    const offsets=frames[k].get('face'),origin=base.get('face');
    const value=n=>offsets[n]-origin[n];
    const row=n=>(1-dx)*value(n)+dx*value(n+2);
    return [0,1].map(a=>row(j+a)*(1-dy)+row(j+a+2*(columns+1))*dy);
  }
  for (const [id,bone] of Object.entries(boneById)){
    const {x,y,w,h}=crops[id];
    const [boneIndex,bx,by]=bones[bone];
    doc.images.push({name:id,path:null,width:w,height:h});
    if(strands[id]||id==='stage'||id==='ribbon'){
      const [cols,rows]=scenery[id]??hairGrid;
      const mesh=grid(crops[id],cols,rows,bx,by);
      const slot=doc.slots.length;
      doc.slots.push(makeSlot(id,boneIndex,{type:'mesh',name:id,image:id,width:w,height:h,
        color:[1,1,1,1],...mesh,hull:0,edges:null,weights:null}));
      const keys=[];
      for(const [k,t] of times.entries()){
        const vertices=[];
        for(let j=0;j<mesh.vertices.length;j+=2){
          const px=bx+mesh.vertices[j],py=by-mesh.vertices[j+1];
          if(strands[id]){
            const [cx,cy]=headWarp(k,px,py);
            const [dx,dy]=strandMotion(strands[id],px,py,t,seconds,meshMode?1:.78);
            vertices.push(cx+dx,cy-dy);
          }else{
            const [dx,dy]=environmentMotion(id,px,py,t,seconds,meshMode?1:.78,W,H);
            vertices.push(dx,-dy);
          }
        }
        setKey(keys,t,{offset:0,vertices});
      }
      clip.deform.push({skin:null,slot,attachment:id,keys});
      continue;
    }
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
    assert.equal(Object.keys(frame).length,Object.keys(layers).length);
    for(const v of Object.values(frame))assert.ok(v.every(Number.isFinite));
  }
  const dist=(a,b)=>Math.max(...a.map((v,j)=>Math.abs(v-b[j])));
  const loop=Math.max(...Object.keys(layers).map(id=>dist(poses.at(-1)[id],poses[0][id])));
  const motionRange=Math.max(...poses.map(frame=>dist(frame.face,poses[0].face)));
  const stageTravel=Math.max(...poses.map(p=>dist(p.stage,poses[0].stage)));
  const bends=Object.fromEntries(hairIds.map(id=>{
    const {tip:[x,y]}=strands[id];
    return [id,Math.max(...times.map(t=>Math.hypot(...strandMotion(strands[id],x,y,t,seconds,mode==='turn'?1:.78))))];
  }));
  // Compare two transverse edges after C# readback. A lock that only
  // follows a rigid head transform would have zero relative rotation.
  const [cols,rows]=hairGrid;
  const edgeAngle=(vertices,r)=>{
    const i=2*r*(cols+1), j=i+2*cols;
    return Math.atan2(vertices[j+1]-vertices[i+1],vertices[j]-vertices[i]);
  };
  const curlDegrees=Object.fromEntries(hairIds.map(id=>[id,Math.max(...poses.map(p=>{
    const delta=edgeAngle(p[id],rows)-edgeAngle(p[id],0);
    return Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))*180/Math.PI;
  }))]));
  const ribbonTravel=Math.max(...poses.map(p=>dist(p.ribbon,poses[0].ribbon)));
  console.log(mode,{loop,motionRange,stageTravel,ribbonTravel,bends,curlDegrees});
  assert.ok(loop<0.001 && motionRange>3 && stageTravel>35);
  assert.ok(ribbonTravel>10 && Object.values(curlDegrees).every(a=>a>1));
  assert.ok(Object.values(bends).every(d=>d>4));
  Object.assign(report[mode],{loop,motionRange,stageTravel,ribbonTravel,bends,curlDegrees,poseCount:poses.length});
}
save('check.json',JSON.stringify(report,null,2));
