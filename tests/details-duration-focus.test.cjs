const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
(async()=>{for(const platform of ['samsung']) {
 const root=require('node:path').resolve(__dirname, '..', 'public');
 const EP={Stage:{},LocalState:{},text:v=>v==null?'':String(v),PlaylistRules:{buildXtreamApiUrl:()=>'/mock'},Http:{get:()=>Promise.resolve({status:200}),json:()=>({info:{},movie_data:{duration:'105',duration_secs:6300}})}};
 const ctx={window:{EP},Promise};vm.createContext(ctx);
 for(const file of ['views/browseView.js','views/detailView.js','services/metadataService.js']) vm.runInContext(fs.readFileSync(root+'/src/'+file,'utf8'),ctx);
 const proto=EP.BrowseView.prototype;
 for(const kind of ['movies','series']) {
 const v={kind,page:2,gridIndex:5,selectedItems:Array.from({length:40},(_,id)=>({id})),renderCategories(){},renderPage(){this.rendered=true}};
 const saved=proto.captureFocus.call(v);assert.equal(saved.id,29);
 v.selectedItems.unshift({id:99});v.page=0;v.gridIndex=0;v.focusArea='categories';
 proto.restoreFocus.call(v,saved);assert.equal(v.page,2);assert.equal(v.gridIndex,6);assert.equal(v.focusArea,'grid');assert.equal(v.hasFocus,true);
 }
 const source=fs.readFileSync(root+'/src/views/detailView.js','utf8');
 const fn=source.slice(source.indexOf('  function durationMinutes(text)'),source.indexOf('  EP.DetailView'));
 vm.runInContext(fn,ctx);
 for(const [value,want] of [['01:45:00',105],['01:45',105],['105',105],['105 min',105],['1h 45min',105],['N/A',0],['-2',0],['1:99',0]]) assert.equal(ctx.durationMinutes(value),want,value);
 const m=await EP.MetadataService.load({type:'movies',stream_id:1},{host:'mock'});assert.equal(m.item.duration,'105');assert.equal(m.item.duration_secs,6300);
 console.log(platform+': duration formats, movie_data fallback, movies/series focus after reorder passed');
}})().catch(e=>{console.error(e);process.exit(1)});
