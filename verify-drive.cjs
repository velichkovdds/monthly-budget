const vm=require('vm'),fs=require('fs'),assert=require('assert/strict');
const script=fs.readFileSync('google-drive-v2.js','utf8');
const data={currency:'EUR',budgets:{'2026-10':1000,'2026-11':1100,'2026-12':1200},expenses:[{id:'a',date:'2026-10-15',amount:12,category:'Other'},{id:'b',date:'2026-11-15',amount:23,category:'Other'},{id:'c',date:'2026-12-15',amount:34,category:'Other'}],categories:['Other'],limits:{'2026-11':{Other:100}}};
const storage=new Map([['budget-google-session-v1',JSON.stringify({token:'fake-token',expiry:Date.now()+1000*60*60})],['budget-google-client-id','fake.apps.googleusercontent.com'],['budget-google-completed-archive-v3',JSON.stringify({'2026-11':true})]]);
const files=new Map([['folder-A',new Set(['monthly-budget-2026-10.json'])],['folder-B',new Set()]]);
let activeFolder='folder-A',uploads=[],events=new Map(),els=new Map();
const get=id=>{if(!els.has(id))els.set(id,{textContent:'',value:''});return els.get(id)};
function context(){
 const window={budgetBackupData:()=>data,addEventListener:(e,fn)=>events.set(e,fn)};
 const fetch=async(url,opt={})=>{
   const u=new URL(url),q=u.searchParams.get('q')||'';
   if(u.pathname.includes('/upload/')){
     const parts=opt.body.split('\r\n\r\n');
     const metadata=JSON.parse(parts[1].split('\r\n--')[0]),body=JSON.parse(parts[2].split('\r\n--')[0]);
     assert.equal(metadata.parents[0],activeFolder);
     assert(!files.get(activeFolder).has(metadata.name),'never overwrite');
     files.get(activeFolder).add(metadata.name);uploads.push({name:metadata.name,body,folder:activeFolder});return {ok:true,status:200,json:async()=>({id:'file'})}
   }
   if(q.includes('mimeType'))return {ok:true,status:200,json:async()=>({files:[{id:activeFolder}]})};
   const name=q.match(/name = '([^']+)'/)?.[1];
   return {ok:true,status:200,json:async()=>({files:files.get(activeFolder).has(name)?[{id:'existing'}]:[]})}
 };
 const ctx=vm.createContext({document:{getElementById:get,addEventListener(){}},window,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},fetch,Date,JSON,Number,Math,Set,Array,Object,encodeURIComponent,Error,console});
 vm.runInContext(script,ctx);
}
(async()=>{
 context();await events.get('budget-ready')();await new Promise(r=>setImmediate(r));assert.equal(uploads.length,1);assert.equal(uploads[0].name,'monthly-budget-2026-11.json');assert.deepEqual(uploads[0].body.expenses.map(x=>x.id),['b']);assert.equal(uploads[0].body.limits['2026-11'].Other,100);
 await get('googleSync').onclick();assert.equal(uploads.length,2);assert.match(uploads[1].name,/monthly-budget-2026-12-manual-/);assert.deepEqual(uploads[1].body.expenses.map(x=>x.id),['c']);
 assert.equal(JSON.parse(storage.get('budget-google-completed-archive-v3'))['2026-11'],true);
 activeFolder='folder-B';context();await events.get('budget-ready')();await new Promise(r=>setImmediate(r));assert.equal(uploads.filter(x=>x.folder==='folder-B').length,2);
 assert.equal(get('googleConnection').textContent,'Google Drive: connected');
 console.log('PASS: original credential/settings retained; prior remote archive skipped; new month archived; current-month manual backup; new Drive folder checks independently; no existing archive overwritten; fictional data only.');
})().catch(err=>{console.error(err);process.exit(1)});
