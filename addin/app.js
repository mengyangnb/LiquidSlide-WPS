(() => {
  const el=id=>document.getElementById(id), preview=el('result');
  let state={bytes:null,deck:null,backdrop:null,drawn:null,native:null,motion:null,frame:0,base:'示例',seq:0,busy:false};
  function status(message,error=false){const n=el('status');n.textContent=message;n.toggleAttribute('data-error',error);}
  function reset(){
    cancelAnimationFrame(state.frame);state.frame=0;state.motion=null;el('offlineMotion').hidden=true;
    state.seq++;state.drawn=null;state.native=null;preview.hidden=true;preview.removeAttribute('src');buttons();
  }
  function buttons(){
    const shape=selectedShape();
    el('preview').disabled=state.busy||!Boolean(shape&&state.backdrop);
    el('embedded').disabled=state.busy||!Boolean(state.deck&&el('slide').value);
    el('save').disabled=state.busy||!state.drawn;
    el('animate').disabled=state.busy||!Boolean(shape&&state.backdrop);
    el('saveMotion').disabled=state.busy||!state.motion;
    el('wpsPreview').disabled=state.busy;el('wpsApply').disabled=state.busy||!state.native;
  }
  const deckSlide=()=>state.deck?.slides.find(s=>String(s.index)===el('slide').value);
  const selectedShape=()=>deckSlide()?.shapes.find(s=>String(s.id)===el('shape').value);
  function setOptions(node,items){
    node.replaceChildren(...items.map(([v,label])=>new Option(label,v)));
    node.disabled=!items.length;
  }
  function onSlide(){
    reset();state.backdrop=null;el('backdrop').value='';
    setOptions(el('shape'),(deckSlide()?.shapes||[]).map(s=>[s.id,s.name+(s.text?' · '+s.text.slice(0,30):'')]));
    buttons();
  }
  function open(bytes,base){
    const deck=LiquidPptx.open(bytes);
    reset();state.base=base;state.bytes=bytes;state.deck=deck;
    setOptions(el('slide'),state.deck.slides.map(s=>[s.index,'第 '+s.index+' 页']));
    onSlide();status(state.deck.slides.length+' 页已加载，请选图形和整页底图。');
  }
  const fileURL=file=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('读取图片失败。'));r.readAsDataURL(file);});
  async function scaleEmbedded(dataUrl,width,height){
    const image=new Image();
    await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('无法读取内嵌底图。'));image.src=dataUrl;});
    const ratio=width/height;
    if(Math.abs(image.width/image.height/ratio-1)<0.001)return dataUrl;
    const c=document.createElement('canvas'),outScale=1700/Math.max(width,height);
    c.width=Math.max(1,Math.round(width*outScale));c.height=Math.max(1,Math.round(height*outScale));
    c.getContext('2d').drawImage(image,0,0,c.width,c.height);
    return c.toDataURL('image/png');
  }
  function listen(id,event,fn){el(id).addEventListener(event,async e=>{try{await fn(e);}catch(err){status(err.message||String(err),true);}finally{buttons();}});}
  listen('pptx','change',async e=>{const f=e.target.files[0];if(f){if(f.size>64*1024*1024)throw Error('PPTX 请小于 64 MB。');open(new Uint8Array(await f.arrayBuffer()),f.name.replace(/\.pptx$/i,''));}});
  listen('slide','change',onSlide);listen('shape','change',reset);listen('preset','change',reset);
  listen('backdrop','change',async e=>{const f=e.target.files[0];reset();state.backdrop=null; if(!f)return;
    if(!['image/jpeg','image/png'].includes(f.type)||f.size>28*1024*1024)throw Error('请选择 28 MB 内的 PNG 或 JPEG。');
    state.backdrop=await fileURL(f);status('整页底图已加载。');});
  listen('embedded','click',async()=>{
    reset();state.backdrop=null;
    const b=state.deck.background(Number(el('slide').value));
    if(!b)throw Error('找不到内嵌整页底图。请在 WPS 里导出该页 PNG。');
    const seq=state.seq, {width,height}=state.deck;
    const source=await fileURL(new Blob([b.data],{type:b.type}));
    const fitted=await scaleEmbedded(source,width,height);
    if(seq!==state.seq)return;
    state.backdrop=fitted;status('已读取内嵌底图；它不包含同页的其他图层。');
  });
  function coords(s){
    const q=12700;
    return {id:String(s.id),slideId:el('slide').value,left:s.x/q,top:s.y/q,width:s.width/q,height:s.height/q,
      rotation:Number(s.rotation||0),adjustment:null,slideWidth:state.deck.width/q,slideHeight:state.deck.height/q,
      shapeMode:s.kind==='ellipse'?'circle':'roundedRectangle',kind:s.kind};
  }
  function show(rendered){
    preview.src=rendered.url;preview.hidden=false;status('预览完成：'+rendered.engine+'。');
  }
  async function run(fn){
    if(state.busy)return;
    state.busy=true;buttons();
    try{await fn();}finally{state.busy=false;buttons();}
  }
  listen('animate','click',()=>run(async()=>{
    reset();
    const seq=state.seq,shape=coords(selectedShape()),idx=Number(el('slide').value);
    if(!['rect','roundRect','ellipse'].includes(shape.kind))throw Error('动态效果仅支持矩形、圆角矩形、椭圆。');
    status('正在读取折射底图…');
    const options={preset:el('preset').value,intensity:72,speed:1,maxWidth:450,maxHeight:310};
    const fx=await LiquidMotion.prepare(state.backdrop,shape,options);
    if(seq!==state.seq)return;
    state.motion={fx,shape,idx};const out=el('offlineMotion');
    out.hidden=false;const start=performance.now();
    const tick=t=>{
      if(seq!==state.seq)return;
      if(!document.hidden)fx.renderFrame(((t-start)/1000/fx.duration)%1,out);
      state.frame=requestAnimationFrame(tick);
    };
    state.frame=requestAnimationFrame(tick);
    status('动态预览已开始；导出后请进入 WPS 放映查看。');
  }));
  listen('saveMotion','click',()=>run(async()=>{
    const m=state.motion, seq=state.seq, original=state.bytes, base=state.base;
    cancelAnimationFrame(state.frame);state.frame=0;
    status('正在编码循环动图…');
    const gif=await MotionGif.encode(m.fx, progress=>status('正在编码动图 '+Math.round(progress*100)+'%'));
    if(seq!==state.seq)return;
    const out=LiquidPlayback.embed(original,m.idx,m.shape.id,gif);
    MotionGif.download(out,base+'-动态玻璃.pptx','application/vnd.openxmlformats-officedocument.presentationml.presentation');
    status('动态 PPTX 已生成。用 WPS 打开并进入放映查看。');
  }));
  listen('preview','click',()=>run(async()=>{
    reset();const seq=state.seq,shape=coords(selectedShape()),idx=Number(el('slide').value);
    status('正在生成纹理…');
    const p=await GlassPort.render(state.backdrop,shape,el('preset').value);
    if(seq!==state.seq)return;
    state.drawn={...p,id:shape.id,idx};show(p);
  }));
  listen('save','click',()=>{
    const d=state.drawn, bytes=Uint8Array.from(atob(d.url.split(',')[1]),c=>c.charCodeAt(0));
    const out=LiquidPptx.open(state.bytes);
    out.apply(d.idx,d.id,bytes,{shadow:false,hideLine:false});
    const url=URL.createObjectURL(new Blob([out.save()],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}));
    const link=document.createElement('a');link.href=url;link.download=state.base+'-LiquidSlide.pptx';document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    status('已生成新的 PPTX，原文件未修改。');
  });
  listen('demo','click',()=>{
    if(!window.LiquidDemo)throw Error('未找到示例，请手动打开 demo 文件夹。');
    const b=Uint8Array.from(atob(LiquidDemo.pptx),c=>c.charCodeAt(0));open(b,'LiquidSlide-示例');
    state.backdrop='data:image/png;base64,'+LiquidDemo.png;status('示例已加载，可以直接点「算玻璃预览」。');
  });
  listen('wpsPreview','click',()=>run(async()=>{
    reset();const seq=state.seq;status('正在导出当前页的底图…');const c=LiquidWps.capture();
    const p=await GlassPort.render(c.url,c.params,el('preset').value);
    if(seq!==state.seq)return;
    state.native={tag:c.tag,url:p.url};show(p);
  }));
  listen('wpsApply','click',()=>run(async()=>{
    const prior=state.native;if(!prior)return;
    state.native=null;
    const c=LiquidWps.capture();
    if(c.tag!==prior.tag)throw Error('选区或坐标已变，请重新预览。');
    const seq=state.seq,statusPreset=el('preset').value;
    status('正在用最新的底图生成纹理…');
    const p=await GlassPort.render(c.url,c.params,statusPreset);
    if(seq!==state.seq)return;
    LiquidWps.apply(c.tag,p.url);show(p);status('已填入原图形。请在 WPS 中确认外观后保存。');
  }));
  if(new URL(location.href).searchParams.has('wps')||LiquidWps.available()){el('wpsPanel').hidden=false;}
  buttons();
})();
