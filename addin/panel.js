(() => {
  'use strict';
  const find = id => document.getElementById(id);
  const host = window.LiquidHost;
  const canvas = find('motionCanvas');
  const radios = Array.from(document.querySelectorAll('[name=preset]'));
  const controls = [find('strength'),find('speed'),...radios];
  const outputIds = ['embed','saveGif','apply'];
  const hint = '编辑时可能只显示首帧，请在放映时检查动效。';
  function options() {
    return {
      preset:radios.find(r=>r.checked).value,
      strength:Number(find('strength').value),
      speed:Number(find('speed').value)
    };
  }
  let scene=null, capture=null, animation=0, timer=0, revision=0;
  let locked=false, phase=0, lastTime=0;
  let play=!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function status(message,type='') {
    const node=find('status');
    node.textContent=message;
    node.dataset.type=type;
  }
  function showError(error) {
    status((error&&error.message)||String(error)||'生成失败，请重新选中形状。','error');
  }
  function availability() {
    for(const id of ['capture','recapture','reset'])find(id).disabled=locked;
    for(const id of outputIds) {
      const action=find(id);
      if(id!=='embed')action.hidden=!host||typeof host[id]!=='function';
      action.disabled=locked||!capture||!scene;
    }
    for(const el of controls)el.disabled=locked;
    find('pause').disabled=locked||!scene;
    find('pause').hidden=!capture;
    find('empty').hidden=!!capture;
    find('recapture').hidden=!capture;
    canvas.hidden=!capture;
    find('stage').setAttribute('aria-busy',String(locked));
  }
  function labels() {
    const {speed,strength}=options();
    find('rate').textContent=speed+'×';
    find('amount').textContent=Math.round(strength*100)+'%';
    for(const el of [find('strength'),find('speed')])
      el.style.setProperty('--fill',((+el.value-Number(el.min))/(Number(el.max)-Number(el.min))*100)+'%');
    find('pauseIcon').setAttribute('d',play?'M6 4v10m6-10v10':'M5 3l9 6-9 6z');
    find('pause').title=play?'暂停预览':'播放预览';
    find('pause').setAttribute('aria-label',find('pause').title);
  }
  function stop() {
    if(animation)cancelAnimationFrame(animation);
    animation=0;lastTime=0;
  }
  function tick(now) {
    animation=0;
    if(!scene||!capture||document.hidden||locked)return;
    try {
      if(!lastTime||now-lastTime>=1000/25) {
        if(play&&lastTime)phase=(phase+(now-lastTime)/(1000*(Number(scene.duration)||4)))%1;
        scene.draw(canvas,phase);
        lastTime=now;
      }
      if(play)animation=requestAnimationFrame(tick);
    } catch(e) {scene=null;stop();availability();showError(e);}
  }
  function redraw() {
    stop();
    if(scene&&!locked&&!document.hidden)animation=requestAnimationFrame(tick);
  }
  async function refresh(id) {
    if(!capture||locked||revision!==id)return;
    try {
      const result=await host.render(capture,options());
      if(revision!==id)return;
      if(!result||typeof result.draw!=='function')throw Error('无法绘制预览，请刷新选区。');
      scene=result;status(hint);
      redraw();
    } catch(e) {if(id===revision)showError(e);}
    finally {availability();}
  }
  function changed(wait=80) {
    if(locked)return;
    labels();
    if(!capture)return;
    stop();clearTimeout(timer);scene=null;availability();
    const id=++revision;
    timer=setTimeout(()=>refresh(id),wait);
  }
  async function pick() {
    if(locked)return;
    stop();clearTimeout(timer);locked=true;
    const id=++revision;
    scene=null;phase=0;
    capture=null;
    availability();
    status('正在读取选区…');
    find('capture').querySelector('span').textContent='正在读取…';
    try {
      if(!host||typeof host.capture!=='function')throw Error('请在 WPS 演示中打开 LiquidSlide 面板。');
      const next=await host.capture();
      const p=next?.params;
      if(!p||!(p.width>0&&p.height>0))throw Error('未获得形状尺寸，请重新选择。');
      const scale=480/Math.max(p.width,p.height);
      canvas.width=Math.max(1,Math.round(p.width*scale));
      canvas.height=Math.max(1,Math.round(p.height*scale));
      capture=next;
      const unit=n=>Number((n*2.54/72).toFixed(1));
      find('shapeLabel').textContent=unit(p.width)+' × '+unit(p.height)+' cm';
    } catch(e) {
      find('shapeLabel').textContent='支持矩形、圆角矩形和椭圆';
      showError(e);
    } finally {
      find('capture').querySelector('span').textContent='预览选中形状';
      locked=false;availability();
    }
    if(capture)await refresh(id);
  }
  async function write(id) {
    if(!scene||!capture||locked||typeof host[id]!=='function')return;
    stop();locked=true;availability();
    const button=find(id),label=button.querySelector('span')||button;
    const title=label.textContent;
    const progress=ratio=>{
      const pct=Math.round(Math.max(0,Math.min(1,Number(ratio)||0))*100);
      label.textContent='生成中 '+pct+'%';
    };
    progress(0);
    status('生成期间请保持选区不变。');
    try {
      const result=await host[id](capture,options(),progress);
      status((typeof result==='string' && result)||({embed:'已插入，请放映当前页查看动效。',saveGif:'GIF 已生成。',apply:'已应用静态填充。'})[id],'done');
    } catch(e) {showError(e);}
    finally {locked=false;label.textContent=title;availability();redraw();}
  }
  for(const id of ['capture','recapture'])find(id).addEventListener('click',pick);
  for(const id of outputIds)find(id).addEventListener('click',()=>write(id));
  for(const radio of radios)radio.addEventListener('change',()=>changed(0));
  for(const id of ['strength','speed'])find(id).addEventListener('input',()=>changed());
  find('reset').addEventListener('click',()=>{
    radios[0].checked=true;find('strength').value='.75';find('speed').value='1';
    phase=0;changed(0);
  });
  find('pause').addEventListener('click',()=>{play=!play;labels();redraw();});
  document.addEventListener('visibilitychange',redraw);
  window.addEventListener('pagehide',()=>{stop();clearTimeout(timer);});
  labels();availability();
})();
