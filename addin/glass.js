(() => {
  const presets={clear:[2,0.09,1,0],white:[3,0.52,0.7,0],black:[3,0.51,0.7,1],frost:[15,0.22,0.55,0]};
  const loadImage=url=>new Promise((resolve,reject)=>{
    const image=new Image(); image.onload=()=>resolve(image); image.onerror=()=>reject(Error('无法读取底图。')); image.src=url;
  });
  function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
  function clipped(n,min,max){return Math.max(min,Math.min(max,n));}
  function boxBlur(src,w,h,r){
    if(!r) return src;
    const tmp=new Uint8ClampedArray(src.length), dst=new Uint8ClampedArray(src.length);
    const d=r*2+1;
    for(let y=0;y<h;y++) for(let ch=0;ch<3;ch++){
      let s=0;for(let k=-r;k<=r;k++) s+=src[(y*w+clipped(k,0,w-1))*4+ch];
      for(let x=0;x<w;x++){tmp[(y*w+x)*4+ch]=s/d;s+=src[(y*w+clipped(x+r+1,0,w-1))*4+ch]-src[(y*w+clipped(x-r,0,w-1))*4+ch];}
    }
    for(let x=0;x<w;x++) for(let ch=0;ch<3;ch++){
      let s=0;for(let k=-r;k<=r;k++) s+=tmp[(clipped(k,0,h-1)*w+x)*4+ch];
      for(let y=0;y<h;y++){dst[(y*w+x)*4+ch]=s/d;s+=tmp[(clipped(y+r+1,0,h-1)*w+x)*4+ch]-tmp[(clipped(y-r,0,h-1)*w+x)*4+ch];}
    }
    return dst;
  }
  function cpu(image,s,preset){
    const [blur,tint,disp,dark]=presets[preset]||presets.clear;
    const zoom=Math.min(2,1700/Math.max(s.slideWidth,s.slideHeight));
    const iw=Math.max(1,Math.round(s.slideWidth*zoom)),ih=Math.max(1,Math.round(s.slideHeight*zoom));
    const w=Math.max(1,Math.round(s.width*iw/s.slideWidth)),h=Math.max(1,Math.round(s.height*ih/s.slideHeight));
    const b=canvas(iw,ih),ctx=b.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(image,0,0,iw,ih);
    const data=boxBlur(ctx.getImageData(0,0,iw,ih).data,iw,ih,Math.max(1,Math.round(blur*zoom)));
    const c=canvas(w,h), cc=c.getContext('2d'), out=cc.createImageData(w,h);
    const rx=w/2,ry=h/2,x0=s.left*iw/s.slideWidth,y0=s.top*ih/s.slideHeight;
    const cX=x0+rx,cY=y0+ry,theta=s.rotation*Math.PI/180,cs=Math.cos(theta),sn=Math.sin(theta);
    const g=s.shapeMode==='circle',bezel=Math.max(2,Math.min(rx,ry)*0.34),shift=bezel*0.43*disp;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const dx=x+0.5-rx,dy=y+0.5-ry; const u=dx/rx,v=dy/ry;
      const dist=g?(1-Math.hypot(u,v))*Math.min(rx,ry):Math.min(rx-Math.abs(dx),ry-Math.abs(dy));
      const edge=clipped(1-dist/bezel,0,1);
      const qx=dx-u*edge*edge*shift,qy=dy-v*edge*edge*shift;
      const sx=clipped(Math.round(cX+cs*qx-sn*qy),0,iw-1),sy=clipped(Math.round(cY+sn*qx+cs*qy),0,ih-1);
      const s0=(sy*iw+sx)*4,o=(y*w+x)*4;
      const light=Math.pow(edge,10)*(19+28*clipped((-u-v)*0.5,0,1));
      for(let k=0;k<3;k++)out.data[o+k]=data[s0+k]*(1-tint)+(dark?8+k*4:255)*tint+light;
      out.data[o+3]=255;
    }
    cc.putImageData(out,0,0); return c.toDataURL('image/png');
  }
  async function render(dataUrl,shape,preset,{forceCPU=false}={}){
    for(const name of ['left','top','width','height','slideWidth','slideHeight','rotation'])
      if(!Number.isFinite(shape[name])) throw Error('图形坐标不可用。');
    if(shape.width<=0||shape.height<=0||shape.slideWidth<=0||shape.slideHeight<=0||
        Math.max(shape.width/shape.slideWidth,shape.height/shape.slideHeight)>2)
      throw Error('图形尺寸超出支持范围。');
    const image=await loadImage(dataUrl);
    if(Math.abs((image.width/image.height)/(shape.slideWidth/shape.slideHeight)-1)>0.025)
      throw Error('底图比例与幻灯片不一致，请导出整页图片，不要使用裁剪截图。');
    if(!forceCPU&&navigator.gpu&&window.LiquidUpstreamEngine){
      try{return {url:await LiquidUpstreamEngine.render(dataUrl,shape,preset),engine:'LiquidSlide · WebGPU'};}
      catch(error){console.info('LiquidSlide WebGPU fallback',String(error));}
    }
    return {url:cpu(image,shape,preset),engine:'Canvas 2D 兼容模式'};
  }
  window.GlassPort={render};
})();
