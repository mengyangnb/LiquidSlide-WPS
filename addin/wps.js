(() => {
  const app=()=>globalThis.Application || globalThis.wps?.WppApplication?.() || null;
  function select(){
    const a=app();
    if(!a)throw Error('没有检测到 WPS 演示加载项接口。');
    const win=a.ActiveWindow, selection=win?.Selection;
    const range=selection?.ShapeRange;
    if(!range||Number(range.Count)!==1)throw Error('请在普通编辑视图里选中一个图形。');
    const shape=range.Item(1), slide=win.View.Slide, pres=a.ActivePresentation;
    if(shape.Id==null||slide.SlideID==null)throw Error('WPS 没有返回图形或页面 ID。');
    const setup=pres.PageSetup, type=Number(shape.AutoShapeType);
    if(Number(shape.Type)!==1||![1,5,9].includes(type))
      throw Error('请选普通的矩形、圆角矩形或椭圆。组合、占位符、图片均不在此版本范围。');
    const params={id:String(shape.Id),slideId:String(slide.SlideID),left:Number(shape.Left),top:Number(shape.Top),
      width:Number(shape.Width),height:Number(shape.Height),rotation:Number(shape.Rotation||0),adjustment:null,
      slideWidth:Number(setup.SlideWidth),slideHeight:Number(setup.SlideHeight),shapeMode:type===9?'circle':'roundedRectangle',kind:type===9?'ellipse':type===5?'roundRect':'rect'};
    if([true,-1,1].includes(shape.HorizontalFlip)||[true,-1,1].includes(shape.VerticalFlip)) throw Error('暂不支持翻转后的图形。');
    if(!Number.isFinite(params.slideWidth)||!Number.isFinite(params.slideHeight)||params.slideWidth<=0||params.slideHeight<=0)
      throw Error('WPS 没有返回幻灯片尺寸。');
    return {a,slide,shape,params,name:String(shape.Name||'选中图形'),page:Number(slide.SlideIndex||0),fs:a.FileSystem,tag:[pres.FullName,...Object.values(params)].join('|')};
  }
  function temp(a,label){
    const dir=String(a.Env.GetTempPath()||'');
    if(!dir.startsWith('/')&&!/^[A-Z]:[\\/]/i.test(dir))throw Error('WPS 没有返回可用的临时目录。');
    return dir.replace(/[\\/]+$/,'')+(dir.includes('\\')?'\\':'/')+'LiquidSlide-'+label+'-'+Date.now()+'-'+Math.random().toString(36).slice(2)+'.png';
  }
  function remove(fs,path){try{fs.Remove?.(path);}catch{}}
  function capture(){
    const selected=select(),{a,slide,shape,params,fs}=selected;
    const rank=Number(shape.ZOrderPosition), shapes=slide.Shapes, targetCount=Number(shapes.Count);
    if(!Number.isInteger(rank)||rank<1||rank>targetCount||typeof slide.Export!=='function')
      throw Error('此 WPS 版本无法按层获取底图，请使用 PPTX 本地工具。');
    const snap=[];
    const hidden=value=>value===0||value===false;
    for(let i=1;i<=targetCount;i++){
      const layer=shapes.Item(i);
      if(i<rank && !globalThis.LiquidPlayback?.isManaged?.(layer,params.id))continue;
      const v=layer.Visible;
      if(![0,-1,false,true].includes(v))throw Error('有图层未提供可读的可见性，已停止预览。');
      snap.push([layer,v]);
    }
    if(!snap.some(([layer])=>String(layer.Id)===params.id))throw Error('当前选中图形不在这页的顶层图形列表中。');
    const path=temp(a,'backdrop'), scale=1700/Math.max(params.slideWidth,params.slideHeight);
    try{
      try{
        for(const [layer,v] of snap) if(!hidden(v)){
          layer.Visible=0;
          if(!hidden(layer.Visible))throw Error('WPS 未能隐藏部分图层，已停止预览。');
        }
        slide.Export(path,'PNG',Math.max(1,Math.round(params.slideWidth*scale)),Math.max(1,Math.round(params.slideHeight*scale)));
      }finally{
        let restoreFailed=false;
        for(const [layer,v] of snap) try{if(layer.Visible!==v)layer.Visible=v;}catch{restoreFailed=true;}
        if(restoreFailed)throw Error('有图层未成功恢复可见性，请撤销操作或关闭这份副本。');
        // Some hosts clear the current selection while hiding it temporarily.
        let selectedId;
        try{selectedId=a.ActiveWindow.Selection.ShapeRange.Item(1).Id;}catch{}
        if(String(selectedId)!==params.id){try{shape.Select?.();}catch{}}

      }
      const raw=fs.readAsBinaryString(path);
      if(typeof raw!=='string'||!raw.startsWith('\x89PNG\r\n\x1a\n'))throw Error('WPS 未生成可读的整页 PNG，可改用 PPTX 本地工具。');
      return {url:'data:image/png;base64,'+btoa(raw),params,tag:selected.tag,name:selected.name,page:selected.page};
    }finally{remove(fs,path);}
  }
  function apply(tag,dataUrl){
    const {a,shape,fs,tag:current}=select();
    if(tag!==current)throw Error('选区或坐标已变，请重新预览。');
    if(!dataUrl.startsWith('data:image/png;base64,'))throw Error('无法识别生成的 PNG。');
    const path=temp(a,'fill');
    try{
      fs.writeAsBinaryString(path,atob(dataUrl.split(',')[1]));
      shape.Fill.UserPicture(path);
    }finally{remove(fs,path);}
  }
  function onLoad(ribbon){globalThis.LiquidWpsRibbon=ribbon;return true;}
  function showPane(){
    const a=app();
    if(!a)return;
    if(!globalThis.LiquidSidePane)globalThis.LiquidSidePane=a.CreateTaskPane(new URL('panel.html',location.href).href);
    globalThis.LiquidSidePane.Visible=true;
  }
  Object.assign(globalThis,{LiquidWps:{capture,apply,selection:select,available:()=>{try{return Boolean(app());}catch{return false;}}},
    LiquidWpsOnLoad:onLoad,LiquidWpsShowPane:showPane});
})();
