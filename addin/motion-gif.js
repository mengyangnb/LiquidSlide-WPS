(() => {
  function framePalette(pixels){
    const sample=new Uint8Array(pixels.length);
    let n=0;
    for(let i=0;i<pixels.length;i+=4) if(pixels[i+3]>=128){
      sample[n++]=pixels[i];sample[n++]=pixels[i+1];sample[n++]=pixels[i+2];sample[n++]=255;
    }
    const palette=n?GifEnc.quantize(sample.subarray(0,n),255,{format:'rgb565'}):[[0,0,0]];
    return palette;
  }
  async function encode(fx,progress=()=>{}){
    const {width:w,height:h,duration}=fx;
    if(!(w>0&&h>0&&w*h<=400000&&Number.isFinite(duration)&&duration>0))throw Error('动画尺寸超出范围。');
    const n=Math.max(24,Math.min(60,Math.round(duration*14)));
    const gif=GifEnc.GIFEncoder({initialCapacity:131072});
    for(let i=0;i<n;i++){
      const canvas=fx.renderFrame(i/n);
      const rgba=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;
      const palette=framePalette(rgba);
      const mapped=GifEnc.applyPalette(rgba,palette,'rgb565');
      for(let j=0;j<mapped.length;j++)mapped[j]=rgba[j*4+3]>=128 ? mapped[j]+1 : 0;
      const delay=Math.max(20,Math.round((i+1)*duration*100/n)*10-Math.round(i*duration*100/n)*10);
      gif.writeFrame(mapped,w,h,{palette:[[0,0,0],...palette],delay,repeat:0,transparent:true,transparentIndex:0,dispose:2});
      progress((i+1)/n);
      if(i%3===2)await new Promise(resolve=>setTimeout(resolve,0));
    }
    gif.finish();
    return gif.bytes();
  }
  function download(bytes,name,mime){
    const url=URL.createObjectURL(new Blob([bytes],{type:mime}));
    const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  globalThis.MotionGif={encode,download};
})();
