// Offline pages use the host's ?lang= setting, or the browser locale.
(() => {
  const terms={
    '风铃 · See Through Studio':'Wind Chime · See Through Studio',
    '2D / 2.5D 演示　↗':'2D / 2.5D demo ↗',
    '拖动风铃，松开观察各部件的回摆':'Drag the bell and release it to see each piece swing.',
    '向左右拖动，松开观察回摆':'Drag sideways and let go',
    '风铃':'Wind chime',
    '铃身、铃舌和纸签各有自己的摆动频率。调低阻尼，看看哪一段最后停下来。':'The bell, clapper and paper strip swing at different rates. Lower the damping to see which settles last.',
    '拨动一下':'Tap the bell','暂停':'Pause','播放':'Play','风力':'Wind','阻尼比':'Damping ratio',
    '播放速度':'Speed','铃身':'Bell','铃舌':'Clapper','纸签':'Strip','复位 ↺':'Reset ↺',
    '各部件相对角度的变化曲线':'Relative swing angles over time',
    '独立弹簧模拟　·　本地运行':'Spring simulation · Offline',
    '愤怒入场 · 动作对照':'Angry Entrance · Motion comparison','愤怒入场':'Angry Entrance',
    'Unity 动作对照':'Unity comparison','查看模式':'View','完整构图':'Full frame',
    '脸部特写':'Face','分层定位':'Layer guide','风铃实验 ↗':'Wind chime ↗',
    '2D 木偶':'2D puppet','点头 · 七束发丝跟随':'Nod · Seven moving locks',
    '2.5D 立绘':'2.5D portrait','转头视差 · 岩环起伏':'Head turn · Rock motion',
    '自动识别 · 把上衣当成脸':'Detected · Shirt','人工标注 · 实际脸部':'Corrected · Face',
    '原图上校正前后的脸框位置':'Detected and corrected face boxes',
    '自动脸框与人工参考框的重叠率为 0。两份动画均使用人工校正的部件轮廓和关节点。':'The detected box missed the face entirely. Both clips use manually corrected outlines and joints.',
    '进度':'Timeline','空格暂停或播放，左右键逐帧查看。左侧发梢、红弧和岩环末端各自摆动。':'Space plays or pauses. Arrow keys step through the hair, red arc and rock motion.'
  };
  const query=new URLSearchParams(location.search).get('lang');
  let selected=/^(zh|en)$/.test(query)?query:(navigator.language.startsWith('zh')?'zh':'en');
  const nodes=[];
  const walker=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
    const node=walker.currentNode,key=node.data.trim();
    if(Object.hasOwn(terms,key)) nodes.push([node,node.data,key]);
  }
  const attrs=[];
  for(const element of document.querySelectorAll('[alt],[aria-label]')){
    for(const attr of ['alt','aria-label']){
      const key=element.getAttribute(attr);
      if(Object.hasOwn(terms,key))attrs.push([element,attr,key]);
    }
  }
  const button=document.getElementById('language');
  window.T=key=>selected==='zh'?key:(terms[key]??key);
  function apply(){
    document.documentElement.lang=selected==='zh'?'zh-CN':'en';
    for(const [node,original,key] of nodes)node.data=original.replace(key,T(key));
    for(const [el,attr,key] of attrs)el.setAttribute(attr,T(key));
    button.textContent=selected==='zh'?'English':'中文';
    for(const link of document.querySelectorAll('a[href*=".html"]')){
      const url=new URL(link.href);url.searchParams.set('lang',selected);link.href=url.href;
    }
    window.dispatchEvent(new Event('ui-language'));
  }
  button.onclick=()=>{selected=selected==='zh'?'en':'zh';apply()};
  apply();
})();
