/* LiquidSlide Motion — native WPP and layered PPTX animated picture export.
   GIF bytes are preserved; the original shape keeps its text, IDs and outline. */
((root)=>{
  'use strict';
  const ok=(v,m)=>{if(!v)throw Error(m);};
  const name=id=>'LiquidSlideMotion_'+id, tag=id=>'LiquidSlideMotion/v2:'+id;
  const isManaged=(pic,id)=>Boolean(pic && String(pic.Name)===name(id) && String(pic.AlternativeText)===tag(id));
  const view=b=>b instanceof Uint8Array?b:new Uint8Array(b);
  function gifBytes(data) {
    const b=view(data);
    ok(b.length>32&&b.length<=32*1024*1024&&/^GIF8[79]a$/.test(String.fromCharCode(...b.slice(0,6)))&&b[b.length-1]===0x3b,'GIF 不完整，或大于 32 MB。');
    let i=13,n=0;
    const colors=f=>{if(f&128)i+=3*(2<<(f&7));};
    const blocks=()=>{while(i<b.length&&b[i])i+=b[i]+1;ok(b[i++]===0,'GIF 数据截断。');};
    colors(b[10]);
    while(i<b.length-1){
      const k=b[i++];
      if(k===0x2c){n++;colors(b[i+8]);i+=10;blocks();}
      else if(k===0x21){i++;blocks();}
      else throw Error('无法识别 GIF 数据块。');
    }
    ok(n>=2&&i===b.length-1,'请提供至少两帧的动态 GIF。');return b;
  }
  function insert(app,slide,shape,gif){
    const data=gifBytes(gif), shapes=slide.Shapes, fs=app.FileSystem;
    const count=Number(shapes.Count), id=String(shape.Id), rank=Number(shape.ZOrderPosition);
    ok(/^\d+$/.test(id)&&Number.isInteger(rank)&&rank>=1&&rank<=count&&String(shapes.Item(rank).Id)===id,'无法确认图层位置，请重新选中原图形。');
    const box=['Left','Top','Width','Height'].map(k=>Number(shape[k]));
    ok(box.every(Number.isFinite)&&box[2]>0&&box[3]>0,'无法读取原图形尺寸。');
    const fill=shape.Fill, visible=fill.Visible;
    ok([0,-1,false,true].includes(visible),'无法读取图形填充状态；请改用离线导出。');
    let old=null;
    for(let i=1;i<=count;i++){
      const s=shapes.Item(i);
      if(String(s.Name)===name(id)){
        ok(!old&&isManaged(s,id)&&String(s.Id)!==id,'有同名图层，未覆盖；请先检查选择窗格。');old=s;
      }
    }
    const dir=String(app.Env.GetTempPath()||'');
    ok(/^(\/|[A-Za-z]:[\\/])/.test(dir),'WPS 临时目录不可用。');
    const path=dir.replace(/[\\/]+$/,'')+(dir.includes('\\')?'\\':'/')+'LiquidMotion-'+Date.now()+'-'+Math.random().toString(36).slice(2)+'.gif';
    const pieces=[];
    for(let i=0;i<data.length;i+=16384)pieces.push(String.fromCharCode(...data.subarray(i,i+16384)));
    let added=null,fillTouched=false,oldNameChanged=false;
    try{
      fs.writeAsBinaryString(path,pieces.join(''));
      added=shapes.AddPicture(path,0,-1,...box);
      ok(added&&Number(shapes.Count)===count+1,'WPS 未添加动图。');
      const rotation=Number(shape.Rotation||0);
      if(rotation)added.Rotation=rotation;
      for(let limit=count+1;Number(added.ZOrderPosition)>rank&&limit>0;limit--)added.ZOrder(3);
      ok(Number(added.ZOrderPosition)===rank&&Number(shape.ZOrderPosition)===rank+1,'WPS 未按预期排列图层，请改用离线导出。');
      if(old){oldNameChanged=true;old.Name=name(id)+'_previous_'+Date.now();}
      added.Name=name(id);added.AlternativeText=tag(id);
      ok(isManaged(added,id),'WPS 未保存动图标识，请改用离线导出。');
      if(visible){fillTouched=true;fill.Visible=0;}
      ok(fill.Visible===false||fill.Visible===0,'WPS 无法设为无填充。');
      if(old)old.Delete();
      return added;
    }catch(err){
      let rollback=true;
      if(fillTouched)try{fill.Visible=visible;}catch{rollback=false;}
      if(added)try{added.Delete();}catch{rollback=false;}
      if(oldNameChanged)try{old.Name=name(id);}catch{rollback=false;}
      if(!rollback)throw Error('WPS 中途失败，图层可能没有完全恢复。请不要保存，重新打开副本。');
      throw err;
    }finally{try{fs.Remove?.(path);}catch{}}
  }

  const P='http://schemas.openxmlformats.org/presentationml/2006/main',
    A='http://schemas.openxmlformats.org/drawingml/2006/main',
    R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    REL='http://schemas.openxmlformats.org/package/2006/relationships',
    CT='http://schemas.openxmlformats.org/package/2006/content-types';
  const kids=(p,ns,tag)=>Array.from(p?.children||[]).filter(e=>e.namespaceURI===ns&&e.localName===tag);
  const one=(p,ns,t)=>kids(p,ns,t)[0];
  const attr=(e,k)=>e?.getAttribute(k);
  const relPath=p=>p.replace(/([^/]+)$/,'_rels/$1.rels');
  const paths=(parent,t)=> {
    ok(t&&!/[\\:?#\0]/.test(t),'无效的文稿部件路径。');
    const list=t.startsWith('/')?[]:parent.split('/').slice(0,-1);
    for(const item of t.split('/')){
      if(item==='..'){ok(list.length>0,'关系路径越界。');list.pop();}
      else if(item&&item!=='.')list.push(item);
    }
    return list.join('/');
  };
  const write=x=>new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+new XMLSerializer().serializeToString(x));
  function newNode(parent,ns,key,attrs={},before=null){
    const node=parent.ownerDocument.createElementNS(ns,key);
    for(const [k,v] of Object.entries(attrs)) node.setAttribute(k,String(v));
    parent.insertBefore(node,before);return node;
  }
  function embed(raw,index,key,gif){
    const data=gifBytes(gif), id=String(key), file=view(raw), zip=root.fflate;
    ok(zip&&file.length<=128*1024*1024,'需要可读且不超过 128 MB 的 PPTX。');
    const seen=new Set();let budget=384*1024*1024;
    const entries=Object.assign(Object.create(null),zip.unzipSync(file,{filter:f=>{
      budget-=f.originalSize;
      ok(!seen.has(f.name)&&seen.size<10000&&f.originalSize<=128*1024*1024&&budget>=0,'重复条目或文稿解压后过大。');
      ok(!/^\/|\\|(^|\/)(\.{1,2}|__proto__|_xmlsignatures|vbaProject\.bin)(\/|$)/i.test(f.name),'请改用普通、未签名和无宏的 PPTX。');
      seen.add(f.name);return true;
    }}));
    function xml(path){
      const b=entries[path];
      ok(b&&b.length<16*1024*1024,'未找到可用的部件：'+path);
      const text=new TextDecoder('utf-8',{fatal:true}).decode(b);
      ok(!/<!DOCTYPE|<!ENTITY/i.test(text),'不支持含实体声明的 PPTX。');
      const doc=new DOMParser().parseFromString(text,'application/xml');
      ok(!doc.getElementsByTagName('parsererror').length,'PPTX 中的 XML 解析失败。');return doc.documentElement;
    }
    const main='ppt/presentation.xml', p=xml(main);
    const keyNode=kids(one(p,P,'sldIdLst'),P,'sldId')[Number(index)-1];
    ok(keyNode,'幻灯片序号无效。');
    const slideRel=kids(xml(relPath(main)),REL,'Relationship').find(n=>attr(n,'Id')===keyNode.getAttributeNS(R,'id')&&attr(n,'Type')===R+'/slide'&&attr(n,'TargetMode')!=='External');
    const page=paths(main,attr(slideRel,'Target'));
    ok(/^ppt\/slides\/[^/]+\.xml$/.test(page),'不支持此页的文稿部件布局。');
    const slide=xml(page), tree=one(one(slide,P,'cSld'),P,'spTree');
    const s=kids(tree,P,'sp').find(n=>attr(one(one(n,P,'nvSpPr'),P,'cNvPr'),'id')===id);
    const props=one(s,P,'spPr'), xfrm=one(props,A,'xfrm'), geom=one(props,A,'prstGeom')||one(props,A,'custGeom');
    ok(s&&xfrm&&geom&&/^\d+$/.test(id),'请使用带有明确坐标和轮廓的未组合原生图形。');
    const attrs=Array.from(slide.getElementsByTagNameNS(P,'cNvPr'));
    const collisions=attrs.filter(e=>attr(e,'name')===name(id)), old=collisions[0]?.parentNode?.parentNode;
    ok(!old||(collisions.length===1&&old.localName==='pic'&&old.parentNode===tree&&attr(collisions[0],'descr')===tag(id)),'已有同名对象，未覆盖。');
    const ids=new Set(attrs.map(n=>attr(n,'id')));let number=2;
    while(ids.has(String(number)))number++;
    const picId=old?attr(collisions[0],'id'):String(number);
    const rp=relPath(page),rels=entries[rp]?xml(rp):document.implementation.createDocument(REL,'Relationships',null).documentElement;
    ok(rels.namespaceURI===REL,'幻灯片关系表无效。');
    const relsList=kids(rels,REL,'Relationship'), oldRid=one(one(old,P,'blipFill'),A,'blip')?.getAttributeNS(R,'embed');
    const oldRelation=relsList.find(n=>attr(n,'Id')===oldRid&&attr(n,'Type')===R+'/image'&&!attr(n,'TargetMode'));
    const oldTarget=attr(oldRelation,'Target')||'';
    const free=!oldRid||Array.from(slide.getElementsByTagNameNS(A,'blip')).filter(n=>n.getAttributeNS(R,'embed')===oldRid).length===1;
    let rid,dst;
    if(oldRelation&&free&&/^\.\.\/media\/liquid-motion-\d+\.gif$/.test(oldTarget)&&!Object.keys(entries).some(k=>k!==rp&&/\.rels$/i.test(k)&&new TextDecoder().decode(entries[k]).includes(oldTarget.split('/').pop()))){
      rid=oldRid;dst=paths(page,oldTarget);
    }else{
      let j=1;
      while(entries['ppt/media/liquid-motion-'+j+'.gif']||relsList.some(n=>attr(n,'Id')==='rIdMotion'+j))j++;
      rid='rIdMotion'+j;dst='ppt/media/liquid-motion-'+j+'.gif';
      newNode(rels,REL,'Relationship',{Id:rid,Type:R+'/image',Target:'../media/liquid-motion-'+j+'.gif'});
      entries[rp]=write(rels);
    }
    if(old)old.remove();
    const pic=newNode(tree,P,'p:pic',{},s), nv=newNode(pic,P,'p:nvPicPr');
    newNode(nv,P,'p:cNvPr',{id:picId,name:name(id),descr:tag(id)});
    newNode(nv,P,'p:cNvPicPr');newNode(nv,P,'p:nvPr');
    const blip=newNode(pic,P,'p:blipFill');
    newNode(blip,A,'a:blip').setAttributeNS(R,'r:embed',rid);
    newNode(newNode(blip,A,'a:stretch'),A,'a:fillRect');
    const overlay=newNode(pic,P,'p:spPr');
    overlay.append(xfrm.cloneNode(true),geom.cloneNode(true));
    const fillNames=['noFill','solidFill','gradFill','blipFill','pattFill','grpFill'];
    for(const n of [...props.children])if(n.namespaceURI===A&&fillNames.includes(n.localName))n.remove();
    newNode(props,A,'a:noFill',{},geom.nextElementSibling);
    const ct=xml('[Content_Types].xml');
    const def=kids(ct,CT,'Default').find(e=>String(attr(e,'Extension')).toLowerCase()==='gif');
    if(!def){
      newNode(ct,CT,'Default',{Extension:'gif',ContentType:'image/gif'},one(ct,CT,'Override')||null);
      entries['[Content_Types].xml']=write(ct);
    }else ok(attr(def,'ContentType')==='image/gif','文稿已有冲突的 GIF 类型定义。');
    entries[dst]=data;entries[page]=write(slide);
    const out=Object.create(null);
    for(const [k,b] of Object.entries(entries))out[k]=[b,{level:/\.(xml|rels|vml)$/i.test(k)?6:0}];
    return zip.zipSync(out);
  }
  root.LiquidPlayback={embed,insert,isManaged,gifBytes};
})(globalThis);
