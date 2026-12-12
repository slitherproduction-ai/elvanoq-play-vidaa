const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../public/src');
const read = p => fs.readFileSync(path.join(root,p),'utf8');
(async () => {
 let calls=[], dns=0, mode='ok';
 const EP={text:v=>v==null?'':String(v), extend:Object.assign,
 Dns:{eligible:()=>{dns++;return true;},shouldUseIp:()=>true,rewrite:()=>{throw Error('Must preserve host');}},
 PlaylistRules:{buildXtreamApiUrl:()=> 'http://provider.example/player_api.php?action=get_series_info&series_id=7',xtreamSeasons:(_h,_u,_p,b)=>b.episodes['1']?[{episodes:b.episodes['1']}]:[]}};
 function XHR(){this.open=(method,url)=>{this.method=method;calls.push(url);};this.send=()=>{if(mode==='cors-cache' && this.method==='GET'){this.onerror();return;}if(mode==='network'){this.onerror();return;}this.status=mode==='403'?403:200;this.responseText=mode==='invalid'?'html':JSON.stringify({episodes:mode==='empty'?{}:{1:[{id:1}]}});this.onload();};this.getResponseHeader=()=>null;}
 const ctx=vm.createContext({window:{EP,location:{host:'app.example',search:''}},XMLHttpRequest:XHR,Promise,JSON,Date,Error});
 vm.runInContext(read('core/http.js'),ctx);vm.runInContext(read('services/metadataService.js'),ctx);
 const item={type:'series',series_id:7}, xt={host:'http://provider.example',username:'test',password:'test'};
 let result=await (EP.MetadataService.clear(),EP.MetadataService.load(item,xt));assert.equal(result.item.seasons.length,1);assert.equal(dns,0);
 for(mode of ['network','403','invalid']){result=await (EP.MetadataService.clear(),EP.MetadataService.load(item,xt));assert.equal(result.found,false);assert.ok(result.error);}
 mode='empty';result=await (EP.MetadataService.clear(),EP.MetadataService.load(item,xt));assert.equal(result.found,true);assert.equal(result.item.seasons.length,0);
 assert.equal(calls.length,6);assert.ok(calls.every(url=>url.startsWith('http://provider.example/')));
 mode='cors-cache';const before=calls.length;result=await (EP.MetadataService.clear(),EP.MetadataService.load(item,xt));assert.equal(result.item.seasons.length,1);assert.equal(calls.length-before,2);assert.equal(calls[before],calls[before+1]);assert.equal(dns,0);
 EP.Stage={setButton:(_b,_i,t)=>{EP.label=t;}};EP.Parental={isBlockedItem:()=>false};
 vm.runInContext(read('views/detailView.js'),ctx);
 const d=Object.create(EP.DetailView.prototype);d.item=item;d.status={};d.buttons=[{}];d.layoutButtons=()=>{};
 d.setMetadata({found:false,error:'Falha de rede'});assert.equal(d.status.textContent,'Falha de rede');assert.equal(d.metadataFailed,true);assert.equal(EP.label,'Tentar novamente');
 console.log('Series direct: domain preserved, no DNS/relay, errors distinct from empty, retry state OK');
})().catch(e=>{console.error(e);process.exit(1);});
