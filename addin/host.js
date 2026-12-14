(() => {
  const toMotion=opts=>({preset:opts.preset,intensity:Math.round(Math.max(0,Math.min(1,opts.strength))*100),speed:opts.speed});
  async function render(capture,opts){
    const fx=await LiquidMotion.prepare(capture.url,capture.params,{...toMotion(opts),maxWidth:430,maxHeight:265});
    return {duration:fx.duration,draw(canvas,phase){fx.renderFrame(phase,canvas);}};
  }
  async function generate(capture,opts,progress=()=>{}){
    const fx=await LiquidMotion.prepare(capture.url,capture.params,{...toMotion(opts),maxWidth:450,maxHeight:310});
    return MotionGif.encode(fx,progress);
  }
  async function embed(prior,opts,progress=()=>{}){
    const current=LiquidWps.capture();
    if(current.tag!==prior.tag)throw Error('文稿、页面或选中形状已变化。请重新抓取背景。');
    const bytes=await generate(current,opts,(value)=>progress(value*0.96));
    const selected=LiquidWps.selection();
    if(selected.tag!==current.tag)throw Error('导出时选区发生变化，未改动文稿。请重新抓取。');
    LiquidPlayback.insert(selected.a,selected.slide,selected.shape,bytes);
    progress(1);
    return '已插入循环动图。进入「放映」确认播放，文字还可以编辑。';
  }
  async function saveGif(capture,opts,progress=()=>{}){
    const bytes=await generate(capture,opts,progress);
    MotionGif.download(bytes,'LiquidSlide-动态玻璃.gif','image/gif');
    return '已生成 GIF。若 WPS 没有响应下载，可从演示文稿中选中动图另存。';
  }
  globalThis.LiquidHost={capture:async()=>LiquidWps.capture(),render,generate,embed,saveGif};
})();
