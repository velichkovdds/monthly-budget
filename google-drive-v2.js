(()=>{'use strict';
const $=id=>document.getElementById(id), TOKEN_KEY='budget-google-session-v1', KEY='budget-google-client-id', DONE='budget-google-completed-archive-v4:', LAST='budget-google-last-success-v2';
let token=null,expiry=0,folder=null,client=null,running=false;
try{const saved=JSON.parse(localStorage.getItem(TOKEN_KEY)||'null');if(saved?.token&&saved?.expiry>Date.now()+60000){token=saved.token;expiry=saved.expiry}else localStorage.removeItem(TOKEN_KEY)}catch{localStorage.removeItem(TOKEN_KEY)}
const status=s=>{$('googleStatus').textContent=s};
const last=()=>{try{return JSON.parse(localStorage.getItem(LAST)||'null')}catch{return null}};
function displayLast(){const v=last(), el=$('googleLastBackup');if(!el)return;el.textContent=v?.time?'Last successful backup: '+new Date(v.time).toLocaleString()+' · '+v.month+' ('+v.files+' file(s))':'Last successful backup: not yet recorded by this version';}
function nextBackup(){const el=$('googleNextBackup');if(!el)return;const d=new Date();el.textContent='Next monthly archive: after '+new Date(d.getFullYear(),d.getMonth()+1,1).toLocaleDateString()+' (when you next open the app with Google Drive connected)';}
function connectionState(){const valid=!!token&&Date.now()<expiry-60000;const el=$('googleConnection');if(el)el.textContent=valid?'Google Drive: connected':'Google Drive: disconnected — tap Connect Google Drive to resume backups';if(!valid&&token){token=null;expiry=0;folder=null;localStorage.removeItem(TOKEN_KEY);status('Google authorization expired. Reconnect to resume monthly backups.')}displayLast();nextBackup();return valid;}

const clientId=()=>localStorage.getItem(KEY)||'';
$('googleClientId').value=clientId();
$('googleSave').onclick=()=>{if(running){status('Wait until the current backup finishes.');return}const v=$('googleClientId').value.trim();if(v&&!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(v)){status('Invalid Google OAuth client ID.');return}localStorage.setItem(KEY,v);client=null;token=null;expiry=0;folder=null;localStorage.removeItem(TOKEN_KEY);connectionState();status('Client ID saved. Now connect Google Drive.')};
function init(){if(!clientId())throw Error('Enter and save your OAuth Client ID first.');if(!window.google?.accounts?.oauth2)throw Error('Google login has not loaded. Try again online.');if(!client)client=google.accounts.oauth2.initTokenClient({client_id:clientId(),scope:'https://www.googleapis.com/auth/drive.file',callback:()=>{}});return client}
function authorize(){return new Promise((resolve,reject)=>{try{const c=init();c.callback=r=>{if(r.error)return reject(Error(r.error));token=r.access_token;expiry=Date.now()+(Number(r.expires_in)||3500)*1000;folder=null;localStorage.setItem(TOKEN_KEY,JSON.stringify({token,expiry}));connectionState();resolve()};c.requestAccessToken({prompt:token?'':'consent'})}catch(e){reject(e)}})}
async function api(url,options={}){if(!token||Date.now()>expiry-60000)throw Error('Google authorization expired. Tap Connect Google Drive again.');const r=await fetch('https://www.googleapis.com/'+(url.includes('uploadType=multipart')?'upload/drive/v3/':'drive/v3/')+url,{...options,headers:{Authorization:'Bearer '+token,...(options.headers||{})}});if(!r.ok)throw Error('Google Drive '+r.status+': '+(await r.text()).slice(0,180));return r.status===204?{}:r.json()}
async function getFolder(){if(folder)return folder;const q=encodeURIComponent("name = 'Monthly Budget Backups' and mimeType = 'application/vnd.google-apps.folder' and trashed = false");let r=await api('files?q='+q+'&fields=files(id,name)&page_size=100');if(r.files?.length)return folder=r.files[0].id;r=await api('files',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Monthly Budget Backups',mimeType:'application/vnd.google-apps.folder'})});return folder=r.id}
async function upload(month,data,manual=false){
 const parent=await getFolder();
 const suffix=manual?'-manual-'+new Date().toISOString().replace(/[:.]/g,'-'):'';
 const name='monthly-budget-'+month+suffix+'.json';
 const q=encodeURIComponent("name = '"+name+"' and '"+parent+"' in parents and trashed = false");
 const existing=await api('files?q='+q+'&fields=files(id,name)&page_size=100');
 if(existing.files?.length)return false; // Never replace an existing archive.
 const body=JSON.stringify({version:1,month,exportedAt:new Date().toISOString(),currency:data.currency,budgets:{[month]:data.budgets[month]??null},expenses:data.expenses.filter(x=>x.date?.slice(0,7)===month),categories:data.categories||[],limits:{[month]:data.limits?.[month]||{}}},null,2);
 const boundary='budget'+Date.now();
 const multipart='--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify({name,mimeType:'application/json',parents:[parent]})+'\r\n--'+boundary+'\r\nContent-Type: application/json\r\n\r\n'+body+'\r\n--'+boundary+'--';
 await api('files?uploadType=multipart&fields=id',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body:multipart});
 return true;
}
async function sync(manual=false){
 if(running){if(manual)status('Backup in progress. Try again when it finishes.');return;}
 const data=window.budgetBackupData?.();if(!data)return;
 running=true;
 try{
  const now=new Date(),current=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
  const months=manual?[current]:[...new Set([...Object.keys(data.budgets||{}),...data.expenses.map(x=>x.date?.slice(0,7))])].filter(m=>/^\d{4}-\d{2}$/.test(m)&&m<current).sort();
  if(!months.length){status('Connected. No completed months yet.');return}
  const folderId=await getFolder(); const doneKey=DONE+folderId;
  let done={};try{done=JSON.parse(localStorage.getItem(doneKey)||'{}')||{}}catch{};let count=0;
  for(const m of months){
   if(!manual&&done[m])continue;
   const created=await upload(m,data,manual);
   if(!manual){done[m]=true;localStorage.setItem(doneKey,JSON.stringify(done));}
   if(created){localStorage.setItem(LAST,JSON.stringify({time:new Date().toISOString(),month:m,files:1}));displayLast();count++;}
  }
  status(count?count+' new JSON archive(s) saved. Existing archives were not replaced.':manual?'No archive created.':'Connected. Completed months are already archived, or no completed months yet.');
 }catch(e){status('Backup failed: '+e.message)}finally{running=false;connectionState()}
}
$('googleConnect').onclick=async()=>{if(running){status('Wait until the current backup finishes.');return}try{await authorize();status('Google Drive connected. Checking monthly archives…');await sync(false)}catch(e){status('Connection failed: '+e.message)}};
$('googleSync').onclick=async()=>{if(!connectionState()){status('Connect Google Drive first.');return}await sync(true)};
$('googleDisconnect').onclick=()=>{if(running){status('Wait until the current backup finishes.');return}if(token&&window.google?.accounts?.oauth2)google.accounts.oauth2.revoke(token,()=>{});token=null;expiry=0;folder=null;localStorage.removeItem(TOKEN_KEY);status('Disconnected. Existing backups remain in Google Drive.');connectionState()};
window.addEventListener('budget-ready',()=>{if(connectionState())sync()});window.addEventListener('budget-data-changed',()=>{if(connectionState())sync(false)});document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(connectionState())sync()}});window.addEventListener('pageshow',()=>{if(connectionState())sync()});window.addEventListener('focus',()=>{if(connectionState())sync()});connectionState();
})();
