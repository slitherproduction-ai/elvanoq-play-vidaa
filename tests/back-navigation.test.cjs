const assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
function setup(withHistory=true) {
 const win={}, doc={}, stack=[{url:'launcher'},{url:'app',state:{existing:1}}];let pos=1,now=10000,actions=0,exits=0,level=3;
 const history=withHistory?{get state(){return stack[pos].state;},replaceState(s){stack[pos]={state:s};},pushState(s){stack.splice(pos+1);stack.push({state:s});pos++;}}:{};
 const EP={keyName:e=>e.keyCode===27||e.keyCode===8?'back':''};
 const document={activeElement:null,addEventListener:(n,f)=>doc[n]=f};
 const window={EP,history,location:{href:'http://app.example/'},addEventListener:(n,f)=>win[n]=f};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/src/core/backNavigation.js'),'utf8'),{window,document,Date:function(){this.getTime=()=>now;}});
 const nav=EP.installBackNavigation({handleKey(){actions++;if(level>0){level--;return true;}return false;}},()=>exits++);
 const event=(more={})=>Object.assign({keyCode:27,preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;}},more);
 return {nav,doc,document,event,history,stack,actions:()=>actions,exits:()=>exits,tick:n=>now+=n,nativeBack(){pos--;win.popstate({state:stack[pos].state});},level:n=>level=n};
}
let t=setup(),e=t.event();t.nav.handleKey(e);assert.ok(e.prevented&&e.stopped);assert.equal(t.actions(),1);
t.nav.handleKey(t.event({repeat:true}));assert.equal(t.actions(),1);
t.nativeBack();assert.equal(t.actions(),1);assert.equal(t.stack.length,3);
t.doc.keyup(t.event());t.tick(400);t.nativeBack();assert.equal(t.actions(),2);assert.equal(t.exits(),0);assert.equal(t.stack.length,3);
t.tick(400);t.nativeBack();assert.equal(t.actions(),3);
t.tick(400);t.nativeBack();assert.equal(t.exits(),1);
assert.equal(t.history.state.existing,1);
t=setup(false);t.nav.handleKey(t.event());assert.equal(t.actions(),1);
t=setup();t.document.activeElement={tagName:'INPUT'};e=t.event({keyCode:8});assert.equal(t.nav.handleKey(e),false);assert.equal(t.actions(),0);assert.equal(e.prevented,undefined);
console.log('Back: native history, one step per press, repeats, duplicate events, root exit and text editing OK');
