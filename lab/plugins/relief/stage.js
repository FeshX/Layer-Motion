// Curved, textured surfaces generated from the original PSD coordinates.
// The source image's painter order is preserved across small camera orbits.
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const canvas=document.querySelector('canvas');
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true});
  const {sin,cos,PI}=Math, tau=2*PI;
  const sat=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>sat(x)**2*(3-2*sat(x));
  const [W,H]=scene.canvas;
  const [left,top,right,bottom]=scene.layers.find(p=>p.role==='face_base').box;
  const D=right-left,cx=(left+right)/2,cy=(bottom+top)/2;
  const closed=side=>scene.layers.some(p=>p.role==='eye_closed_'+side);
  const lids={L:closed('L'),R:closed('R')};
  // All distances below are scaled by face width, independent of resolution.
  function surface(role,x,y,u,v,order) {
    const dx=(x-cx)/D, dy=(y-cy)/D;
    const head=Math.sqrt(Math.max(.04,1-(dx/.74)**2-(dy/.9)**2));
    const torso=.285-.11*dx*dx;
    const seam=smooth((dy-.26)/.7);
    const waist=smooth((dy-2.01)/1.74);
    const jacket=torso*(1-waist)+(.33+.65*v)*sin(PI*u)*waist;
    let z;
    if(/^(face|eye|iris|brow|mouth|cheek)/.test(role)) z=.46*head+.04;
    else if(role==='front_hair') z=.51*head+.09;
    else if(role.includes('side_hair')) z=.32+.06*sin(PI*u);
    else if(role==='back_hair'){
      // Near shoulder cut-outs use a shared surface so the art stays joined.
      const lock=smooth((dy-.32)/.33)*(1-smooth((Math.abs(dx)-1.16)/.75));
      z=(-.21-.105*sin(PI*u)*sin(PI*v))*(1-lock)+(torso-.044)*lock;
    }
    else if(role.startsWith('ear')||role==='hair_accessory') z=-.08+.15*seam;
    else if(role.startsWith('leg')) z=-.1+.14*sin(PI*u);
    else if(role==='coat_back') z=-.18+.2*v;
    else if(role==='skirt') z=jacket;
    else if(role.startsWith('arm')) z=torso*(1-v)+.14*v*sin(PI*u);
    else if(role==='neck') z=.31-.06*v;
    else z=torso+({ribbon:.11,collar:.035}[role]||0);
    return D*(z+order*.0007);
  }

  function mesh(part,order) {
    const [l,t,r,b]=part.box;
    const nx=Math.max(3,Math.min(56,Math.ceil((r-l)*14/D)));
    const ny=Math.max(3,Math.min(56,Math.ceil((b-t)*14/D)));
    const rest=[],uv=[],faces=[];
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const a=j*(nx+1)+i,u=i/nx,v=j/ny,x=l+(r-l)*u,y=t+(b-t)*v;
      rest.push(x,y,surface(part.role,x,y,u,v,order));uv.push(u,v);
      if(i&&j)faces.push(a-nx-2,a-1,a,a-nx-2,a,a-nx-1);
    }
    return {...part,order,rest,uv,faces:new Uint16Array(faces),positions:new Float32Array(rest.length),nx,ny};
  }
  const parts=scene.layers.map(mesh);
  function shader(kind,src) {
    const obj=gl.createShader(kind);
    gl.shaderSource(obj,'#version 300 es\n'+src);
    gl.compileShader(obj);
    if(!gl.getShaderParameter(obj,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(obj));
    return obj;
  }
  let program;
  async function setup(){
    if(!gl)throw Error('WebGL 2 unavailable');
    program=gl.createProgram();
    gl.attachShader(program,shader(gl.VERTEX_SHADER,`
      layout(location=0) in vec3 position;
      layout(location=1) in vec2 uv;
      out vec2 tex;
      uniform vec2 scale;
      void main() {
        tex = uv;
        gl_Position = vec4(position.xy * scale, 0.0, 1.0-position.z*0.04);
      }`));
    gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`
      precision highp float;
      in vec2 tex;
      uniform sampler2D image;
      uniform vec2 grid;
      out vec4 color;
      void main() {
        color=texture(image, tex);
        if(grid.x>0.0){
          vec2 p=tex*grid;
          vec2 d=abs(fract(p-0.5)-0.5)/max(fwidth(p),vec2(0.00001));
          float line=1.0-smoothstep(0.3,1.25,min(d.x,d.y));
          color.rgb=mix(color.rgb,vec3(0.1,0.96,0.83)*color.a,line*0.73);
        }
      }`));
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    await Promise.all(parts.map(async p=>{
      const image=new Image();image.src='data:image/png;base64,'+p.png;
      await image.decode();
      p.texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,p.texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      gl.generateMipmap(gl.TEXTURE_2D);
      for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
      p.vao=gl.createVertexArray();gl.bindVertexArray(p.vao);
      for(const [index,values] of [p.positions,new Float32Array(p.uv)].entries()){
        const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
        gl.bufferData(gl.ARRAY_BUFFER,values,index?gl.STATIC_DRAW:gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(index);gl.vertexAttribPointer(index,index?2:3,gl.FLOAT,false,0,0);
        if(!index)p.buffer=buf;
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,p.faces,gl.STATIC_DRAW);
    }));
  }

  let tick=0, relief=true, full=false, lines=false, yaw=0, pitch=0;
  let playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  let zh=(new URLSearchParams(location.search).get("lang")||preferred||navigator.language).startsWith('zh');
  function draw(){
    const ratio=Math.min(devicePixelRatio,2);
    const w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio));
    if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h}
    gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT);
    const span=full?H*1.02:Math.min(H,cy+D*2.51);
    const zoom=Math.min(h/span,w/(full?W*1.12:span*.95));
    const center=full?H/2:span*.49;
    gl.uniform2f(gl.getUniformLocation(program,'scale'),2*zoom*D/w,-2*zoom*D/h);
    const a=tick*tau/6;
    const gap=+$('split').value/100,axis=relief?yaw*PI/180:0,tilt=relief?pitch*PI/180:0;
    const co=cos(axis),si=sin(axis),ct=cos(tilt),st=sin(tilt);
    const blink=Math.min(Math.abs(tick-1.5),Math.abs(tick-4.5))<.078;
    for(const p of parts){
      const {role,rest,positions,uv}=p;
      if(/^(eye_|iris)/.test(role)&&lids[role.slice(-1)]&&blink!==role.startsWith('eye_closed_'))continue;
      const back=role==='back_hair',side=role.startsWith('side_hair'),arm=role.startsWith('arm');
      const sign=role.endsWith('L')?1:-1;
      const breathe=.025*(1-cos(2*a))*D;
      for(let k=0,j=0;k<rest.length;k+=3,j+=2){
        let x=rest[k]-cx, y=rest[k+1]-cy;
        const u=uv[j],v=uv[j+1];
        const z=relief?rest[k+2]+gap*D*(p.order/parts.length-.5)*3.5:0;
        if(back||side){
          const weight=smooth((v-(back?.16:0))/(back?.84:1))*(back?smooth((Math.abs(x)/D-.94)/.72):1);
          x+=weight*D*(back?.145:.068)*(sin(2*a-v*2+u*2+sign*.5)+.32*sin(3*a-2*v));
          y+=weight*D*.045*cos(2*a+u*3-v);
        }else if(arm)x+=sign*D*.047*sin(a*2-.5)*v;
        else if(role==='ribbon')x+=.04*D*sin(2*a)*v;
        else if(role==='coat_back')y+=.105*D*sin(a*2-.55)*u;
        y-=breathe*(1-smooth((y/D-.6)/3.4));
        const turned=x*co+z*si, depth=z*co-x*si;
        positions[k]=turned/D;
        positions[k+1]=(y*ct-depth*st+cy-center)/D;
        positions[k+2]=(depth*ct+y*st)/D;
      }
      gl.bindVertexArray(p.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,p.buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,positions);
      gl.bindTexture(gl.TEXTURE_2D,p.texture);
      gl.uniform2f(gl.getUniformLocation(program,'grid'),lines?p.nx:0,p.ny);
      gl.drawElements(gl.TRIANGLES,p.faces.length,gl.UNSIGNED_SHORT,0);
    }
    $('angle').value=yaw.toFixed(1)+'°';$('gap').value=Math.round(gap*100)+'%';$('yaw').value=yaw;
  }

  function labels(){
    document.documentElement.lang=zh?'zh-CN':'en';
    document.querySelectorAll('[data-en]').forEach(e=>e.textContent=zh?e.dataset.zh:e.dataset.en);
    $('lang').textContent=zh?'English':'中文';
    $('play').textContent=zh?(playing?'暂停':'播放'):(playing?'Pause':'Play');
    $('view').textContent=zh?(full?'半身':'全身'):(full?'Portrait':'Full body');
    $('stats').textContent=parts.length+(zh?' 个部件 · ':' parts · ')+W+' × '+H;
    for(const [id,value] of [['grid',lines],['front',!relief],['depth',relief]])$(id).setAttribute('aria-pressed',value);
    $('split').disabled=$('yaw').disabled=!relief;
  }
  function orbit(){
    yaw=relief?22*sin(tick*tau/6):0;
    pitch=relief?5*sin(tick*tau/3):0;
  }
  function init(){
    document.querySelector('h1').textContent=scene.tag;
    for(const [id,fn] of Object.entries({
      lang:()=>zh=!zh, play:()=>playing=!playing,view:()=>full=!full,grid:()=>lines=!lines,
      front:()=>{relief=false;yaw=pitch=0},depth:()=>{relief=true;orbit()},
      reset:()=>{tick=yaw=pitch=0;lines=full=playing=false;relief=true;$('split').value=0}
    }))$(id).onclick=()=>{fn();labels();draw()};
    $('save').onclick=()=>saveModel(parts,scene.tag,cx,H);
    $('yaw').oninput=()=>{playing=false;yaw=+$('yaw').value;labels();draw()};
    $('split').oninput=draw;
    const onDrag=e=>{
      if(!canvas.hasPointerCapture(e.pointerId))return;
      playing=false;relief=true;
      const rect=canvas.getBoundingClientRect();
      yaw=56*(sat((e.clientX-rect.left)/rect.width)-.5);
      pitch=20*(.5-sat((e.clientY-rect.top)/rect.height));
      labels();draw();
    };
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);onDrag(e)};
    canvas.onpointermove=onDrag;
    let last=performance.now();
    function frame(now){
      if(playing){tick=(tick+Math.min(.1,(now-last)/1000))%6;orbit();draw()}
      last=now;requestAnimationFrame(frame);
    }
    labels();draw();new ResizeObserver(draw).observe(canvas);requestAnimationFrame(frame);
    window.seekRelief=seconds=>{playing=false;tick=(seconds%6+6)%6;orbit();labels();draw()};
  }
  setup().then(init).catch(e=>$('error').textContent=e.message);
})();
