/* LiquidSlide offline compatibility layer. Requires fflate UMD. No network or disk I/O. */
(function (global) {
  "use strict";
  const P = "http://schemas.openxmlformats.org/presentationml/2006/main";
  const A = "http://schemas.openxmlformats.org/drawingml/2006/main";
  const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const REL = "http://schemas.openxmlformats.org/package/2006/relationships";
  const CT = "http://schemas.openxmlformats.org/package/2006/content-types";
  const fills = ["noFill","solidFill","gradFill","blipFill","pattFill","grpFill"];
  const child = (e, space, key) => e && Array.from(e.children).find(n => n.namespaceURI === space && n.localName === key);
  const children = (e, space, key) => e ? Array.from(e.children).filter(n => n.namespaceURI === space && n.localName === key) : [];
  const ensure = (ok, text) => { if (!ok) throw new Error(text); };
  const get = (e, key, fallback) => e && e.hasAttribute(key) ? e.getAttribute(key) : fallback;
  const num = (e, key, fallback) => Number(get(e, key, fallback));
  const png = [137,80,78,71,13,10,26,10];
  const isPng = b => b && b.length > 32 && png.every((v,i) => b[i] === v);
  function relPath(part) { return part.replace(/([^/]+)$/, "_rels/$1.rels"); }
  function target(part, source) {
    if (!source || /[\\?#:]|\u0000/.test(source)) return null;
    const stack = source.startsWith("/") ? [] : part.split("/").slice(0,-1);
    for (const bit of source.split("/")) {
      if (bit === "..") { if (!stack.length) return null; stack.pop(); }
      else if (bit && bit !== ".") stack.push(bit);
    }
    return stack.join("/");
  }
  function parse(bytes) {
    const raw = new TextDecoder("utf-8", {fatal:true}).decode(bytes);
    ensure(!/<!DOCTYPE|<!ENTITY/i.test(raw), "不支持带 DTD 的 XML。");
    const doc = new DOMParser().parseFromString(raw, "application/xml");
    ensure(!doc.getElementsByTagName("parsererror").length && doc.documentElement, "文件中的 XML 无效。");
    return doc;
  }
  function packXml(doc) {
    return new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      new XMLSerializer().serializeToString(doc.documentElement));
  }
  function draw(parent, tag, attrs, before) {
    const n = parent.ownerDocument.createElementNS(A, "a:" + tag);
    for (const [key,v] of Object.entries(attrs || {})) n.setAttribute(key,String(v));
    parent.insertBefore(n,before || null);
    return n;
  }
  function pictureFill(sp, id, opts) {
    const fillSlot = el => Array.from(el.children).find(n => n.namespaceURI === A && fills.includes(n.localName));
    let x;
    while ((x = fillSlot(sp))) x.remove();
    const after = (...tags) => Array.from(sp.children).find(n => n.namespaceURI === A && tags.includes(n.localName));
    const fill = draw(sp,"blipFill", {rotWithShape: "1"}, after("ln","effectLst","effectDag","scene3d","sp3d","extLst"));
    draw(fill,"blip").setAttributeNS(R,"r:embed",id);
    draw(draw(fill,"stretch"),"fillRect");
    if (opts.hideLine) {
      const line = child(sp,A,"ln") || draw(sp,"ln",{},after("effectLst","effectDag","scene3d","sp3d","extLst"));
      while ((x = fillSlot(line))) x.remove();
      draw(line,"noFill",{},line.firstElementChild);
    }
    if (opts.shadow && !child(sp,A,"effectDag")) {
      const list = child(sp,A,"effectLst") || draw(sp,"effectLst",{},after("scene3d","sp3d","extLst"));
      const prev = child(list,A,"outerShdw");
      if (prev) prev.remove();
      const following = Array.from(list.children).find(n => n.namespaceURI === A && ["prstShdw","reflection","softEdge"].includes(n.localName));
      const shadow = draw(list,"outerShdw",{blurRad:114300,dist:50800,dir:5400000,algn:"ctr",rotWithShape:"0"},following);
      draw(draw(shadow,"srgbClr",{val:"152036"}),"alpha",{val:20000});
    }
  }
  function box(spPr) {
    const xf = child(spPr,A,"xfrm"), off = child(xf,A,"off"), ext = child(xf,A,"ext");
    if (!off || !ext || num(xf,"rot",0)%21600000 || /^(1|true)$/.test(get(xf,"flipH","")) || /^(1|true)$/.test(get(xf,"flipV",""))) return null;
    const x=num(off,"x"), y=num(off,"y"), width=num(ext,"cx"), height=num(ext,"cy");
    return [x,y,width,height].every(Number.isFinite) && width>0 && height>0 ? {x,y,width,height} : null;
  }
  function open(input) {
    const zip = global.fflate;
    ensure(zip && zip.unzipSync && zip.zipSync, "找不到随附的 fflate 组件。");
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    const MiB = 1024*1024;
    ensure(bytes.length < 128*MiB, "文件过大。请先仅保存需要处理的幻灯片，建议小于 128 MB。");
    const names = new Set(); let budget = 384*MiB;
    const files = Object.assign(Object.create(null),zip.unzipSync(bytes,{filter:entry => {
      const name=entry.name; budget -= entry.originalSize;
      ensure(budget>=0 && entry.originalSize<=128*MiB && names.size<10000, "文稿解压后过大。请拆分后再试。");
      ensure(!names.has(name) && !/^\/|\\|(^|\/)(\.\.?|__proto__)(\/|$)/.test(name), "压缩包内部路径异常。");
      ensure(!/(^|\/)(_xmlsignatures|vbaProject\.bin)(\/|$)/i.test(name), "无法处理含数字签名或宏的文稿，请另存普通 PPTX 副本。");
      names.add(name); return true;
    }}));
    const cache = new Map(), dirty = new Set();
    function xml(path) {
      if (!cache.has(path)) {
        ensure(files[path] && files[path].length < 16*MiB, "缺少可读取的 PPTX 部件：" + path);
        cache.set(path, parse(files[path]));
      }
      return cache.get(path).documentElement;
    }
    function links(path) {
      const r=relPath(path);
      if (!cache.has(r) && !files[r]) cache.set(r,document.implementation.createDocument(REL,"Relationships",null));
      const list=xml(r); ensure(list.namespaceURI===REL,"关系表无效。"); return list;
    }
    function resolve(path, id, kind) {
      const rel = children(links(path),REL,"Relationship").find(n => n.getAttribute("Id")===id);
      if (!rel || rel.getAttribute("TargetMode")==="External" || rel.getAttribute("Type")!==R+"/"+kind) return null;
      return target(path,rel.getAttribute("Target"));
    }
    const path = "ppt/presentation.xml", p = xml(path), types=xml("[Content_Types].xml");
    ensure(p.namespaceURI===P && types.namespaceURI===CT,"请用 WPS 另存为普通 .pptx（不支持严格 Open XML 格式）。");
    const size = child(p,P,"sldSz"), width=num(size,"cx"), height=num(size,"cy");
    ensure(width>0 && height>0,"无法读取幻灯片尺寸。");
    const references=[];
    const slides = children(child(p,P,"sldIdLst"),P,"sldId").map((el,i) => {
      const s=resolve(path,el.getAttributeNS(R,"id"),"slide");
      ensure(s && /^ppt\/slides\/[^/]+\.xml$/.test(s),"找不到第 "+(i+1)+" 页。");
      const cs=child(xml(s),P,"cSld"), tree=child(cs,P,"spTree"), objects=new Map();
      const shapes=[];
      for (const shape of children(tree,P,"sp")) {
        const sp = child(shape,P,"spPr"), nv = child(child(shape,P,"nvSpPr"),P,"cNvPr"), b = box(sp);
        const id=get(nv,"id",""), geom=child(sp,A,"prstGeom");
        if (!b || !id || objects.has(id) || get(nv,"hidden","0")==="1") continue;
        const text=Array.from(shape.getElementsByTagNameNS(A,"t"),n=>n.textContent).join(" ").trim();
        const kind = get(geom,"prst",child(sp,A,"custGeom") ? "custom" : "rect");
        if (["line","lineInv"].includes(kind)) continue;
        shapes.push({id,name:get(nv,"name","Shape "+id),kind,text,...b}); objects.set(id, sp);
      }
      references.push({s,cs,tree,objects});
      return {index:i+1,shapes};
    });
    ensure(slides.length>0,"没有可读的幻灯片。");
    function page(index) {
      ensure(Number.isInteger(+index) && references[+index-1],"幻灯片编号无效。"); return references[+index-1];
    }
    function background(index) {
      const {s,cs,tree}=page(index);
      const first=Array.from(tree.children).find(n => n.namespaceURI===P && !["nvGrpSpPr","grpSpPr"].includes(n.localName));
      let fill=child(child(child(cs,P,"bg"),P,"bgPr"),A,"blipFill"), source="background";
      if (first && first.localName==="pic") {
        const b=box(child(first,P,"spPr"));
        if (b && [b.x,b.y,b.width-width,b.height-height].every(v=>Math.abs(v)<=10)) {
          fill=child(first,P,"blipFill");source="picture";
        }
      }
      if (!fill || child(fill,A,"tile")) return null;
      const crop=child(fill,A,"srcRect"), rect=child(child(fill,A,"stretch"),A,"fillRect");
      if ([crop,rect].some(e=>e && Array.from(e.attributes).some(a=>Number(a.value)!==0))) return null;
      const blip=child(fill,A,"blip");
      if (!blip || Array.from(blip.children).some(n=>n.localName!=="extLst")) return null;
      const part=resolve(s,blip.getAttributeNS(R,"embed"),"image"), data=files[part];
      if (!data) return null;
      const type=isPng(data) ? "image/png" : (data[0]===255&&data[1]===216&&data[2]===255) ? "image/jpeg" : null;
      return type ? {data:data.slice(),type,source} : null;
    }
    const pending=new Map();
    function apply(index, id, pixels, opts={}) {
      const {s,objects}=page(index), sp=objects.get(String(id));
      ensure(sp,"目标必须是未组合、未旋转且有明确位置的原生形状。");
      const image=pixels instanceof Uint8Array ? pixels : new Uint8Array(pixels);
      ensure(image.length<=32*MiB && isPng(image),"请提供 32 MB 以内的 PNG 图片。");
      if (!pending.has(sp)) {
        const list=links(s), ids=new Set(children(list,REL,"Relationship").map(n=>n.getAttribute("Id")));
        let i=1;
        while (ids.has("rIdGlass"+i) || files["ppt/media/liquidslide-"+i+".png"]) i++;
        const file="liquidslide-"+i+".png", rid="rIdGlass"+i, entry="ppt/media/"+file;
        const relation=list.ownerDocument.createElementNS(REL,"Relationship");
        relation.setAttribute("Id",rid); relation.setAttribute("Type",R+"/image"); relation.setAttribute("Target","../media/"+file);
        list.appendChild(relation); dirty.add(relPath(s));
        const current=children(types,CT,"Default").find(n=>get(n,"Extension","").toLowerCase()==="png");
        if (!current || current.getAttribute("ContentType")!=="image/png") {
          const item=types.ownerDocument.createElementNS(CT,current ? "Override" : "Default");
          item.setAttribute(current ? "PartName" : "Extension",current ? "/"+entry : "png"); item.setAttribute("ContentType","image/png");
          types.insertBefore(item,child(types,CT,"Override")||null); dirty.add("[Content_Types].xml");
        }
        pending.set(sp,{rid,entry});
      }
      const record=pending.get(sp);
      files[record.entry]=image.slice(); pictureFill(sp,record.rid,opts); dirty.add(s);
    }
    function save() {
      if (!dirty.size) return bytes.slice();
      const out=Object.create(null);
      for (const [name, data] of Object.entries(files)) {
        out[name] = dirty.has(name) ? packXml(cache.get(name)) : [data,{level:/\.(xml|rels|vml)$/i.test(name)?6:0}];
      }
      for (const name of dirty) if (!out[name]) out[name]=packXml(cache.get(name));
      return zip.zipSync(out,{level:6});
    }
    return {width,height,slides,background,apply,save};
  }
  global.LiquidPptx=Object.freeze({open});
})(window);
