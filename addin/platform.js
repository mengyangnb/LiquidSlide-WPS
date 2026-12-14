// Keep native paths for WPS, converting only browser requests to file URLs.
globalThis.LiquidPlatform = (() => {
  function temp(app, label, extension) {
    const env = app.Env || globalThis.wps?.Env;
    let dir = String(env?.GetTempPath?.() || '');
    const win = /^[a-z]:[\\/]/i.test(dir) || /^\\\\[^\\]+\\[^\\]+/.test(dir);
    if (!win && !dir.startsWith('/')) throw Error('无法获取 WPS 临时目录，请检查加载项权限。');
    if (win) dir = dir.replace(/\//g, '\\');
    return dir.replace(/[\\/]+$/, '') + (win ? '\\' : '/') +
      'LiquidSlide-' + label + '-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.' + extension;
  }
  function fileURL(path) {
    const encoded = path.replace(/\\/g, '/').split('/').map((part, i) =>
      i === 0 && /^[a-z]:$/i.test(part) ? part : encodeURIComponent(part)).join('/');
    return encoded.startsWith('//') ? 'file:' + encoded :
      (encoded.startsWith('/') ? 'file://' : 'file:///') + encoded;
  }
  function filesystem(app) {
    const fs = app.FileSystem || globalThis.wps?.FileSystem;
    if (!fs) throw Error('当前 WPS 未提供 FileSystem，请检查版本及加载项权限。');
    return fs;
  }
  function write(fs, path, binary) {
    if (typeof fs.writeAsBinaryString === 'function') fs.writeAsBinaryString(path, binary);
    else if (typeof fs.writeAsBase64 === 'function') fs.writeAsBase64(path, btoa(binary));
    else throw Error('当前 WPS 不支持写入图片。');
  }
  function png(fs, path) {
    let raw;
    try { raw = fs.readAsBinaryString(path); } catch {}
    if (ArrayBuffer.isView(raw) || raw instanceof ArrayBuffer) {
      const bytes = ArrayBuffer.isView(raw) ? new Uint8Array(raw.buffer,raw.byteOffset,raw.byteLength) : new Uint8Array(raw);
      raw = '';
      for(let i=0;i<bytes.length;i+=8192) raw += String.fromCharCode(...bytes.subarray(i,i+8192));
    }
    if (typeof raw === 'string' && raw.startsWith('\x89PNG')) return btoa(raw);
    if (typeof raw === 'string' && raw.startsWith('\xff\xd8')) return btoa(raw);
    const normalize = s => String(s || '').replace(/^data:image\/[^;]+;base64,/, '').replace(/\s/g,'');
    let b64 = normalize(raw);
    if (!/^(iVBOR|\/9j\/)/.test(b64)) {
      try { b64 = normalize(fs.readAsBase64(path)); } catch {}
    }
    if (/^(iVBOR|\/9j\/)/.test(b64)) return b64;
    try {
      const x = new XMLHttpRequest();
      x.open('GET',fileURL(path),false);
      x.overrideMimeType('text/plain; charset=x-user-defined');
      x.send();
      const bytes=x.responseText.replace(/[\s\S]/g,k=>String.fromCharCode(k.charCodeAt(0)&255));
      if (bytes.startsWith('\x89PNG')) return btoa(bytes);
    } catch {}
    throw Error('WPS 未能导出或读取背景图，请检查临时目录权限及 WPS 版本。');
  }
  return {temp,fileURL,filesystem,write,png};
})();
