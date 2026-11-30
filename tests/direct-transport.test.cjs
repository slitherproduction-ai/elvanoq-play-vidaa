const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../public/src/core/http.js'), 'utf8');
async function scenario(result, proxyMode) {
  const calls = [];
  const EP = {Config:{proxyUrl:'/api/fetch',proxyMode}, extend:Object.assign};
  function XHR() {
    this.open = (method,url) => { this.method=method;this.url=url; };
    this.setRequestHeader = () => {};
    this.getResponseHeader = () => null;
    this.send = () => {
      calls.push({method:this.method,url:this.url});
      if(this.method==='POST'){this.status=200;this.responseText='{}';this.onload();return;}
      if(result==='network')return this.onerror();
      if(result==='timeout')return this.ontimeout();
      this.status=result;this.responseText='{}';this.onload();
    };
  }
  vm.runInNewContext(source, {window:{EP,location:{host:'tv.example',search:''}},XMLHttpRequest:XHR,Promise,Date,Error});
  for(let n=0;n<2;n++) {
    try { const response=await EP.Http.get('http://provider.example/player_api.php',5000);
      assert.equal(response.status,result);
    } catch(error) { assert.ok(result==='network'||result==='timeout',String(error)); }
  }
  assert.equal(calls.length,2);
  assert.ok(calls.every(x=>x.url==='http://provider.example/player_api.php'));
  await EP.Http.postJson('/api/portal',{action:'server-code-resolve'});
  assert.equal(calls[2].url,'/api/portal');
  assert.equal(calls[2].method,'POST');
}
(async()=>{for(const mode of ['auto','always'])for(const result of [200,0,401,403,404,500,'network','timeout'])await scenario(result,mode);
console.log('16 cenários: conexão direta sem relay; Portal preservado');
})().catch(e=>{console.error(e);process.exitCode=1;});
