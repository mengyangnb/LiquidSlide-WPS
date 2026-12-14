const assert = require('node:assert/strict');
const fs = require('node:fs');
require('./addin/platform.js');
const p = globalThis.LiquidPlatform;
for (const [dir,expected] of [
  ['C:\\用户 A\\#%\\','file:///C:/%E7%94%A8%E6%88%B7%20A/%23%25/'],
  ['D:/Temp/','file:///D:/Temp/'],
  ['\\\\server\\share\\tmp','file://server/share/tmp/'],
  ['/private/tmp','file:///private/tmp/']
]) {
  const file=p.temp({Env:{GetTempPath:()=>dir}},'travel','gif');
  assert(p.fileURL(file).startsWith(expected+'LiquidSlide-travel-'));
  if (!dir.startsWith('/')) assert(!file.includes('/'));
}
assert.throws(()=>p.temp({Env:{GetTempPath:()=> 'relative'}},'x','png'));
const raw='\x89PNG\r\n\x1a\n', b64=btoa(raw);
for(const value of [raw,b64,'data:image/png;base64,'+b64,Buffer.from(raw,'latin1')])
  assert.equal(p.png({readAsBinaryString:()=>value},'test'),b64);
assert.equal(p.png({readAsBase64:()=>b64},'test'),b64);
let written;
p.write({writeAsBase64:(path,data)=>written=data},'test',raw);
assert.equal(written,b64);
for(const page of ['index','panel']) {
  const html=fs.readFileSync('addin/'+page+'.html','utf8');
  for(const [,src,body] of html.matchAll(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g))
    new Function(src?fs.readFileSync('addin/'+src,'utf8'):body);
}
