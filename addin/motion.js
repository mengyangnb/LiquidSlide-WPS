/*
 * LiquidSlide WPS / procedural moving lens, no WebGL or network required.
 * The input is an unoccluded full-slide PNG/JPEG. The output is local RGBA,
 * including shape alpha. renderFrame(phase) reuses its canvas; snapshot each
 * frame immediately when encoding. A complete period is phase = 0..1.
 */
(function (host) {
  'use strict';
  const TAU = Math.PI * 2;
  const styles = {
    clear: {fog: 0.005, glass: [204,228,255], tint: 0.085, bend: 1, spec: 1},
    white: {fog: 0.014, glass: [255,253,251], tint: 0.50, bend: 0.84, spec: 1.1},
    black: {fog: 0.010, glass: [10,15,36], tint: 0.59, bend: 0.96, spec: 0.83},
    frost: {fog: 0.046, glass: [223,239,255], tint: 0.24, bend: 0.74, spec: 0.93}
  };
  const cap = (x,lo,hi) => Math.max(lo,Math.min(x,hi));
  const finite = (x,fallback) => Number.isFinite(x) ? x : fallback;
  const canvas = (w,h) => {
    const c=document.createElement('canvas'); c.width=w; c.height=h; return c;
  };
  const readImage = url => new Promise((resolve,reject)=>{
    if(typeof url!=='string'||!/^data:image\/(?:png|jpe?g|webp);base64,/i.test(url)){
      reject(Error('动效需使用本地图片作为底图。')); return;
    }
    const im=new Image();
    im.onload=()=>resolve(im);
    im.onerror=()=>reject(Error('无法解码底图，请重新取景。'));
    im.src=url;
  });

  // Two separable box passes give a triangular blur kernel with predictable
  // results in embedded WebViews, including ones without context.filter.
  function soften(rgb,w,h,r) {
    if(r<1)return;
    const tmp=new Uint8ClampedArray(rgb.length),span=2*r+1;
    function pass(src,dst,n,rows,stride,step){
      for(let k=0;k<rows;k++)for(let c=0;c<3;c++){
        const a=k*step+c;
        let sum=0;
        for(let j=-r;j<=r;j++)sum+=src[a+cap(j,0,n-1)*stride];
        for(let j=0;j<n;j++){
          dst[a+j*stride]=sum/span;
          sum+=src[a+Math.min(n-1,j+r+1)*stride]-src[a+Math.max(0,j-r)*stride];
        }
      }
    }
    for(let i=0;i<2;i++){pass(rgb,tmp,w,h,4,4*w);pass(tmp,rgb,h,w,4*w,4);}
  }

  async function prepare(dataUrl,s,opts={}) {
    for (const key of ['left','top','width','height','slideWidth','slideHeight']){
      if (!Number.isFinite(s?.[key]) || (!['left','top'].includes(key) && s[key]<=0))
        throw Error('图形缺少有效的尺寸或坐标。');
    }
    const im=await readImage(dataUrl);
    if(Math.abs((im.width/im.height)/(s.slideWidth/s.slideHeight)-1)>0.025)
      throw Error('底图比例与幻灯片不符，请提供整页图。');
    const style=Object.prototype.hasOwnProperty.call(styles,opts.preset)?styles[opts.preset]:styles.clear;
    const intensity=cap(finite(Number(opts.intensity),65),0,100)/100;
    const speed=cap(finite(Number(opts.speed),1),0.5,2);
    const maxW=cap(finite(Number(opts.maxWidth),560),8,1440);
    const maxH=cap(finite(Number(opts.maxHeight),360),8,1440);
    const scale=Math.min(maxW/s.width,maxH/s.height);
    const width=Math.max(1,Math.round(s.width*scale)),height=Math.max(1,Math.round(s.height*scale));
    const w=width,h=height,m=Math.min(w,h),hw=w/2,hh=h/2;
    const kind=s.kind||(s.shapeMode==='circle'?'ellipse':'roundRect');
    const isEllipse=kind==='ellipse'||kind==='circle';
    const rad=kind==='rect'?0:m*cap(finite(s.adjustment,1/6),0,0.5);
    const angle=finite(s.rotation,0)*Math.PI/180;
    const pad=Math.ceil(m*0.15)+4,sw=w+2*pad,sh=h+2*pad;
    const backdrop=canvas(sw,sh);
    const bctx=backdrop.getContext('2d',{willReadFrequently:true});
    bctx.fillStyle='#fff';bctx.fillRect(0,0,sw,sh);
    bctx.translate(sw/2,sh/2);bctx.rotate(-angle);bctx.scale(w/s.width,h/s.height);
    bctx.drawImage(im,-s.left-s.width/2,-s.top-s.height/2,s.slideWidth,s.slideHeight);
    const rgb=bctx.getImageData(0,0,sw,sh).data;
    soften(rgb,sw,sh,Math.round(style.fog*m));
    const count=w*h;
    const output=canvas(w,h),context=output.getContext('2d');
    const frame=context.createImageData(w,h),dst=frame.data;
    // Precompute local normals, lens curvature, two traveling surface waves,
    // orbiting rim glints and a curved specular streak's spatial phase.
    const fields=new Float32Array(count*12);
    for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
      const dx=x+0.5-hw,dy=y+0.5-hh,u=dx/hw,v=dy/hh;
      let nx=0,ny=0,d=0;
      if(isEllipse){
        const len=Math.hypot(u,v),q=Math.hypot(u/hw,v/hh);
        d=q>1e-10?(1-len)*len/q:m/2;
        if(q>1e-10){nx=u/hw/q;ny=v/hh/q;}
      } else {
        const ax=Math.abs(dx)-hw+rad,ay=Math.abs(dy)-hh+rad;
        const cx=Math.max(ax,0),cy=Math.max(ay,0),z=Math.hypot(cx,cy);
        d=rad-z-Math.min(Math.max(ax,ay),0);
        if(z>0){nx=Math.sign(dx)*cx/z;ny=Math.sign(dy)*cy/z;}
        else if(ax>ay)nx=Math.sign(dx);else ny=Math.sign(dy);
      }
      dst[i*4+3]=255*cap(0.5+d,0,1);
      if(d<=-0.5)continue;
      const n=i*12,border=cap(1-d/(m*0.175),0,1),bevel=border*border;
      const edge=cap(1-(d-0.5)/Math.max(1.6,0.013*m),0,1);
      const a=2.9*u+1.15*v+0.85*Math.sin(3.5*v-0.4*u);
      const b=3.9*v-1.2*u+0.72*Math.cos(3.2*u+v);
      const q=Math.atan2(v,u),bump=m*style.bend*(0.035+0.056*intensity);
      fields[n]=x+pad-nx*bump*bevel-dx*0.032;
      fields[n+1]=y+pad-ny*bump*bevel-dy*0.032;
      const warp=m*style.bend*intensity*(0.038+0.038*bevel);
      fields[n+2]=warp*(Math.sin(a)+0.24*Math.cos(b));
      fields[n+3]=warp*(Math.cos(a)+0.24*Math.sin(b));
      fields[n+4]=warp*(0.21*Math.cos(a)+0.74*Math.sin(b));
      fields[n+5]=warp*(-0.21*Math.sin(a)-0.74*Math.cos(b));
      fields[n+6]=Math.cos(q);fields[n+7]=Math.sin(q);
      fields[n+8]=bevel;
      fields[n+9]=edge;
      fields[n+10]=u+0.29*v+0.13*Math.sin(3.8*v+u);
      fields[n+11]=-(nx+ny)*0.48;
    }

    function renderFrame(phase,target=output){
      if(!Number.isFinite(phase))throw Error('需要有效的动画相位。');
      const t=(phase-Math.floor(phase))*TAU;
      const co=Math.cos(t),si=Math.sin(t);
      const keyX=Math.cos(t-2.25),keyY=Math.sin(t-2.25);
      const sweep=1.33*Math.sin(t-0.6),flow=Math.sin(2*t+0.4);
      const [red,green,blue]=style.glass,tint=style.tint;
      for(let i=0,j=0,n=0;i<count;i++,j+=4,n+=12){
        if(!dst[j+3])continue;
        const bx=fields[n]+co*fields[n+2]+si*fields[n+3];
        const by=fields[n+1]+co*fields[n+4]+si*fields[n+5];
        const sx=cap(bx,0,sw-1.01),sy=cap(by,0,sh-1.01);
        const ix=sx|0,iy=sy|0,a=sx-ix,b=sy-iy;
        const p=(iy*sw+ix)*4,k=p+4*sw;
        const lens=fields[n+8],edge=fields[n+9];
        const dot=fields[n+6]*keyX+fields[n+7]*keyY;
        const hotspot=Math.max(dot,0),shadow=Math.max(-dot,0);
        const h2=hotspot*hotspot,h4=h2*h2,h8=h4*h4;
        const drift=fields[n+10]-sweep+fields[n+4]*flow*0.004;
        const wide=1/(1+24*drift*drift),narrow=1/(1+1650*drift*drift);
        const light=fields[n+11];
        const rim=edge*(0.35+0.27*light)+lens*(0.07+0.11*light);
        const shimmer=intensity*((0.46*lens+0.82*edge)*(h8*h8+0.33*shadow*shadow*shadow*shadow)
                            +0.26*wide+0.13*narrow);
        const spec=cap((rim+shimmer)*style.spec,0,0.97);
        const shade=(1-spec)*(1-0.16*lens);
        const T=tint*shade,src=shade-T,S=255*spec;
        const t0=(1-a)*(1-b)*src,t1=a*(1-b)*src,t2=(1-a)*b*src,t3=a*b*src;
        dst[j]=rgb[p]*t0+rgb[p+4]*t1+rgb[k]*t2+rgb[k+4]*t3+red*T+S;
        dst[j+1]=rgb[p+1]*t0+rgb[p+5]*t1+rgb[k+1]*t2+rgb[k+5]*t3+green*T+S;
        dst[j+2]=rgb[p+2]*t0+rgb[p+6]*t1+rgb[k+2]*t2+rgb[k+6]*t3+blue*T+S;
      }
      if(target.width!==w)target.width=w;if(target.height!==h)target.height=h;
      (target===output?context:target.getContext('2d')).putImageData(frame,0,0);
      return target;
    }
    return {width,height,duration:4/speed,renderFrame};
  }
  host.LiquidMotion={prepare,renderFrame:(fx,phase,target)=>fx.renderFrame(phase,target)};
})(globalThis);
