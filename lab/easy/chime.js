(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const controls = ['wind','damp','speed'].map(byId);
  const stage = document.querySelector('.stage');
  const art = byId('art');
  const curves = [...document.querySelectorAll('#history path')].slice(1);
  const parts = ['bell','clapper','tail'];
  const trace = parts.map(() => []);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let time = 0, last, playing = !reduced, drag = null, bank, phase = 1;

  for (let i=1; i<112; i++) {
    const star=document.createElementNS('http://www.w3.org/2000/svg','circle');
    star.setAttribute('cx',(Math.sin(i*71)+1)*370);
    star.setAttribute('cy',(Math.sin(i*13)+1)*210);
    star.setAttribute('r',0.4+i%4*0.32);
    star.setAttribute('fill','#fffbd6');
    star.setAttribute('opacity',0.24+(i%7)/12);
    byId('sky').append(star);
  }

  function configure() {
    const damping = +byId('damp').value/100;
    bank = new MotionBank(parts.map((id,i)=>({
      id, damping, hz:[0.68,1.15,1.73][i], limit:[18,20,31][i],
      drive:{wind:[9,4,16][i],hand:[14,6,7][i],lead:i===1?-0.32:0,bob:i===2?-0.38:0},
      follow:1, lag:0
    })));
  }

  function labels() {
    byId('pause').textContent = T(playing?'暂停':'播放');
    byId('windOut').value = byId('wind').value+'%';
    byId('dampOut').value = (+byId('damp').value/100).toFixed(2);
    byId('speedOut').value = (+byId('speed').value/100).toFixed(2)+' ×';
  }

  function paint(dt, draw=true) {
    // Relative rotations are applied about the three suspension points.
    const wind = +byId('wind').value/100;
    const gust = Math.sin(2.46*time)+0.37*Math.sin(4.1*time+1.7)+0.23*Math.sin(6.9*time);
    const lead = bank.step({},0);
    const angles = bank.step({wind:drag===null?wind*gust:0,hand:drag??0,
                              lead:lead.bell,bob:lead.clapper},dt);
    parts.forEach((id,i)=>{
      if (draw) byId(id).setAttribute('transform','rotate('+angles[id].toFixed(3)+')');
      const points = trace[i];
      if (points.length>=151) points.shift();
      points.push((41-angles[id]*1.24).toFixed(1));
      if (!draw) return;
      const line = points.map((y,n)=>((151-points.length+n)*2)+','+y);
      curves[i].setAttribute('d','M'+line.join(' '));
    });
  }

  function tick(now) {
    const dt = Math.max(0,Math.min(0.05,(now-(last??now))/1000));
    last = now;
    if (playing) {
      const elapsed = dt*(+byId('speed').value/100);
      time += elapsed;
      paint(elapsed);
    }
    requestAnimationFrame(tick);
  }

  function pull(event) {
    if (!stage.hasPointerCapture(event.pointerId)) return;
    const point = new DOMPoint(event.clientX,event.clientY).matrixTransform(art.getScreenCTM().inverse());
    drag = Math.max(-1,Math.min(1,(260-point.x)/135));
  }
  stage.onpointerdown = e => {
    stage.setPointerCapture(e.pointerId);
    playing=true;labels();pull(e);
  };
  stage.onpointermove = pull;
  stage.onlostpointercapture = () => { drag=null; };
  byId('kick').onclick = () => {
    playing=true;labels();
    phase *= -1;
    bank.kick('bell',phase*66);
    bank.kick('clapper',-phase*96);
    bank.kick('tail',phase*205);
  };
  byId('pause').onclick = () => {playing=!playing;labels();};
  byId('reset').onclick = () => {
    for(const input of controls) input.value=input.defaultValue;
    for(const points of trace) points.length=0;
    time=0;phase=1;drag=null;playing=!reduced;
    configure();labels();paint(0);
  };
  for (const input of controls) input.oninput=()=>{
    if(input.id==='damp') bank.setDamping(+input.value/100);
    labels();
  };
  window.addEventListener('ui-language',labels);
  configure();labels();
  if (playing) {
    for (let i=0;i<150;i++) {
      time += 1/60;
      paint(1/60,false);
    }
  }
  paint(0);requestAnimationFrame(tick);
})();
