const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function harness() {
  const timers = new Map(); let next = 0, xhr;
  const requests=[];
  class FakeXHR {
    constructor() { xhr = this; requests.push(this); this.upload = {}; this.headers = {}; }
    open(method,url) { this.url=url; }
    setRequestHeader(k,v) { this.headers[k] = v; }
    send() { this.sent = true; }
    abort() { this.aborted = true; this.onabort?.(); }
    respond(status,body) { this.status = status; this.responseText = JSON.stringify(body); this.onload(); }
    progress(loaded,total=100) { this.upload.onprogress({loaded,total,lengthComputable:true}); }
  }
  const module = {exports:{}};
  const context = {
    exports:module.exports, module, process:{env:{}},
    XMLHttpRequest:FakeXHR, FormData:class {append() {}},
    window:{}, localStorage:{getItem:()=> 'token'},
    setTimeout:(fn,delay)=> {const id=++next; timers.set(id,{fn,delay});return id;},
    clearTimeout:id=>timers.delete(id),
    fetch:async()=>({ok:true,json:async()=>({ok:true})}),
  };
  const source = fs.readFileSync(require('node:path').join(__dirname,'../lib/api.ts'),'utf8');
  vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText+'\nexports.uploadRequest=uploadRequest;',context);
  const values=[];
  return {
    start:signal=>module.exports.uploadRequest('/app-releases','{}',p=>values.push(p),signal),
    full:signal=>module.exports.api.uploadRelease({file:{name:'app.apk',size:9*1024*1024,slice:()=>({})},notes:'',mandatory:false},p=>values.push(p),signal),
    requests,
    get xhr(){return xhr;}, timers, values,
    expire() { const [id,timer]=[...timers.entries()][0]; timers.delete(id); timer.fn(); },
  };
}

test('a stalled transfer releases the form and aborts the request',async()=>{
  const h=harness(), result=h.start(); h.xhr.progress(75);
  assert.deepEqual(h.values,[75]); h.expire();
  await assert.rejects(result,/tidak bergerak selama 90 detik/);
  assert.equal(h.xhr.aborted,true); assert.equal(h.timers.size,0);
});
test('actual progress resets the idle deadline and success clears it',async()=>{
  const h=harness(), result=h.start();
  const before=[...h.timers.keys()][0]; h.xhr.progress(20);
  assert.ok(!h.timers.has(before));
  const after=[...h.timers.keys()][0]; h.xhr.progress(20);
  assert.ok(h.timers.has(after),'duplicate events do not hide a stall');
  h.xhr.upload.onload(); assert.equal(h.values.at(-1),100);
  h.xhr.respond(201,{id:12,version:'1.0.8'});
  assert.equal((await result).id,12); assert.equal(h.timers.size,0);
});
test('waiting for the server has a separate explanation',async()=>{
  const h=harness(), result=h.start(); h.xhr.upload.onload(); h.expire();
  await assert.rejects(result,/Periksa riwayat versi/);
});
test('cancel, network errors, total timeout and server errors settle the request',async()=>{
  for(const mode of ['cancel','network','timeout','version','invalid']) {
    const h=harness(), controller=new AbortController(), result=h.start(controller.signal);
    if(mode==='cancel') controller.abort();
    if(mode==='network') h.xhr.onerror();
    if(mode==='timeout') h.xhr.ontimeout();
    if(mode==='version') h.xhr.respond(400,{message:'Build harus lebih baru'});
    if(mode==='invalid') h.xhr.respond(201,null);
    await assert.rejects(result); assert.equal(h.timers.size,0);
    assert.equal(h.xhr.aborted,true);
  }
});

async function tick() { for(let i=0;i<12;i++) await Promise.resolve(); }
test('large APK is sent sequentially in small parts and finalized once',async()=>{
  const h=harness(), result=h.full();
  assert.match(h.xhr.url,/uploads$/);
  h.xhr.respond(201,{id:'session-1',chunkSize:4*1024*1024}); await tick();
  for(const end of [4,8,9]) {
    assert.match(h.xhr.url,new RegExp(`chunks\\?offset=${(end===4?0:end===8?4:8)*1024*1024}$`));
    h.xhr.respond(201,{received:end*1024*1024}); await tick();
  }
  assert.match(h.xhr.url,/session-1\/finish$/);
  assert.equal(h.values.at(-1),100);
  h.xhr.respond(201,{id:12,version:'1.0.8'});
  assert.equal((await result).id,12);
  assert.equal(h.requests.length,5); assert.equal(h.timers.size,0);
});
test('lost chunk acknowledgement retries the same offset, without restarting the APK',async()=>{
  const h=harness(), result=h.full();
  h.xhr.respond(201,{id:'retry',chunkSize:4*1024*1024}); await tick();
  h.xhr.respond(201,{received:4*1024*1024}); await tick();
  const failedUrl=h.xhr.url; h.xhr.onerror(); await tick();
  h.expire(); await tick();
  assert.equal(h.xhr.url,failedUrl);
  h.xhr.respond(201,{received:8*1024*1024}); await tick();
  h.xhr.respond(201,{received:9*1024*1024}); await tick();
  h.xhr.respond(201,{id:12,version:'1.0.8'});
  await result; assert.equal(h.timers.size,0);
});
test('an already cancelled request never sends the file',async()=>{
  const h=harness(), controller=new AbortController(); controller.abort();
  await assert.rejects(h.start(controller.signal),/dibatalkan/);
  assert.ok(!h.xhr.sent); assert.equal(h.timers.size,0);
});
