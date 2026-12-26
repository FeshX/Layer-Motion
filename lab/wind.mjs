// Coordinates are in illustration pixels, with positive y down. Bend is in radians.
const tau = 2 * Math.PI;
const smooth = x => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};
export function progress({root:[x0,y0],tip:[x1,y1]}, x, y) {
  const u = x1-x0, v = y1-y0;
  return ((x-x0)*u + (y-y0)*v) / (u*u+v*v);
}

export function grid({x,y,w,h}, cols, rows, bx, by) {
  const vertices=[], uvs=[], triangles=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const u=i/cols,v=j/rows,n=j*(cols+1)+i;
    vertices.push(x+u*w-bx, by-y-v*h);
    uvs.push(u,v);
    if(i&&j)triangles.push(n-1,n,n-cols-2,n-cols-2,n,n-cols-1);
  }
  return {vertices,uvs,triangles};
}

// Drive a chain by angular deflection, integrating the tangents so that a
// strand curls without the tip stretching when the gust changes direction.
export function strandMotion(strand,x,y,t,period,strength) {
  const {root:[x0,y0],tip:[x1,y1],delay,bend}=strand;
  const s=Math.max(0,progress(strand,x,y));
  if (!s || t===0 || t===period) return [0,0];
  const phase=tau*t/period;
  const gust = (lag,frequency) =>
    Math.sin(frequency*(phase-lag)) + Math.sin(frequency*lag);
  const u=x1-x0, v=y1-y0;
  let dx=0,dy=0,angle=0;
  const segments=8;
  for(let k=0;k<segments;k++){
    const q=Math.min(1,s*(k+.5)/segments);
    const lag=(delay+q*.23)*tau/period;
    angle=bend*strength*smooth(q/.84)*(
      .79*gust(lag,2)+.49*gust(lag*.8,3)+.26*gust(lag,5)+.28*Math.sin(phase));
    const c=Math.cos(angle)-1, sn=Math.sin(angle);
    dx+=(c*u-sn*v)*s/segments;
    dy+=(sn*u+c*v)*s/segments;
  }
  // Rotate the width of the lock as well as its centerline.
  const a=x-x0-u*s,b=y-y0-v*s;
  return [dx+(Math.cos(angle)-1)*a-Math.sin(angle)*b,
    dy+Math.sin(angle)*a+(Math.cos(angle)-1)*b];
}

export function environmentMotion(id,x,y,t,period,strength,W,H) {
  const phase=tau*t/period;
  if(t===0||t===period)return [0,0];
  const wave=(cycles,lag)=>Math.sin(phase*cycles-lag)+Math.sin(lag);
  if(id==='ribbon'){
    const q=(x-380)/420;
    return [strength*(12*wave(2,q*2.6)+5*wave(3,q*4.7)),
      strength*(24*wave(2,q*3.2)+10*wave(3,1+q*4.1))];
  }
  // The two ends of the stone ring counter-swing. Keep the outside border
  // pinned, including the parts clipped off at the top of the source image.
  const nx=(x-W/2)/(W/2), ny=(y-H/2)/(H/2);
  const lag=1.15*nx-.88*ny;
  const corner=smooth((Math.abs(nx)+Math.abs(ny))*.7);
  const tail=Math.exp(-(((x-670)/340)**2+((y-965)/225)**2));
  const horn=Math.exp(-(((x-465)/305)**2+((y-275)/240)**2));
  const dx=-ny*36*wave(1,lag)+18*wave(2,lag+ny)+horn*18*wave(2,-.8);
  const dy=nx*37*wave(1,lag)+20*corner*wave(2,lag+nx)
    +tail*60*wave(1,.22)-horn*33*wave(2,.45)+6*wave(3,nx+ny);
  return [dx*strength*smooth(Math.min(x,W-x)/190),
    dy*strength*smooth(Math.min(y,H-y)/169)];
}
