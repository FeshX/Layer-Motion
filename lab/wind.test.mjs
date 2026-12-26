import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {environmentMotion, grid, progress, strandMotion} from './wind.mjs';

const guide=JSON.parse(readFileSync(new URL('../demo/anger/guide.json',import.meta.url),'utf8'));
const strands=Object.values(guide.strands);
const [width,height]=guide.size;
const times=Array.from({length:121},(_,i)=>i/30);
const distance=xy=>Math.hypot(...xy);

test('seven anchored strands bend independently and loop without jumps',()=>{
  assert.equal(strands.length,7);
  const peaks=[];
  const trajectories=new Set();
  for(const lock of strands){
    assert.equal(progress(lock,...lock.root),0);
    assert.equal(progress(lock,...lock.tip),1);
    const tips=times.map(t=>{
      assert.equal(distance(strandMotion(lock,...lock.root,t,4,1)),0);
      assert.equal(distance(strandMotion(lock,...lock.tip,t,4,0)),0);
      return strandMotion(lock,...lock.tip,t,4,1);
    });
    assert.deepEqual(tips[0],[0,0]);
    assert.deepEqual(tips.at(-1),tips[0]);
    const peak=Math.max(...tips.map(distance));
    assert.ok(peak>7 && peak<100);
    peaks.push(peak);
    trajectories.add(tips.map(xy=>(distance(xy)/peak).toFixed(2)).join(','));
  }
  assert.equal(trajectories.size,7);
  assert.ok(Math.max(...peaks)>75);
});

test('the frame stays covered while stone and ribbon move separately',()=>{
  const move=(id,x,y,t)=>environmentMotion(id,x,y,t,4,1,width,height);
  const traces=times.map(t=>{
    for(const x of [0,width]) assert.equal(Math.abs(move('stage',x,400,t)[0]),0);
    for(const y of [0,height]) assert.equal(Math.abs(move('stage',700,y,t)[1]),0);
    return [move('stage',670,965,t),move('ribbon',670,500,t)];
  });
  assert.deepEqual(traces[0],[[0,0],[0,0]]);
  assert.deepEqual(traces.at(-1),traces[0]);
  assert.ok(Math.max(...traces.map(([stone])=>distance(stone)))>45);
  assert.ok(Math.max(...traces.map(([,arc])=>distance(arc)))>25);
  assert.notDeepEqual(traces[36][0],traces[36][1]);
});

test('background grid covers every UV and keeps triangle winding during motion',()=>{
  const {vertices,uvs,triangles}=grid({x:0,y:0,w:width,h:height},26,20,0,0);
  assert.equal(vertices.length,27*21*2);
  assert.equal(uvs.length,vertices.length);
  assert.deepEqual(uvs.slice(0,2),[0,0]);
  assert.deepEqual(uvs.slice(-2),[1,1]);
  assert.equal(triangles.length,26*20*6);
  for(const t of times){
    const moved=[];
    for(let i=0;i<vertices.length;i+=2){
      const x=vertices[i],y=-vertices[i+1];
      const [dx,dy]=environmentMotion('stage',x,y,t,4,1,width,height);
      moved.push([x+dx,-y-dy]);
    }
    for(let i=0;i<triangles.length;i+=3){
      const [a,b,c]=triangles.slice(i,i+3).map(v=>moved[v]);
      assert.ok((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>0);
    }
  }
});
