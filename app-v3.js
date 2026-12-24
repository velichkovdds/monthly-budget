(()=>{'use strict';
const $=id=>document.getElementById(id), {t,locale,language}=window.budgetI18n, tr=t;
const KEY='my-budget-pwa-v1', THEME='budget-dark';
const baseCats=['Groceries','Restaurants','Transport','Utilities','Home','Shopping','Health','Entertainment','Travel','Other'];
const bg={Groceries:'Хранителни стоки',Restaurants:'Ресторанти',Transport:'Транспорт',Utilities:'Сметки',Home:'Дом',Shopping:'Пазаруване',Health:'Здраве',Entertainment:'Развлечения',Travel:'Пътувания',Other:'Други'};
const icons={Groceries:'🛒',Restaurants:'☕',Transport:'🚘',Utilities:'⚡',Home:'⌂',Shopping:'🛍',Health:'✚',Entertainment:'♫',Travel:'✈',Other:'•'};
const colors=['#419d80','#ce9256','#6e88bf','#a379c2','#66a9bd','#d17485','#9ea656','#7f9b9d','#a9a0d4','#85918b'];
const dateString=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
let today=dateString(new Date()), nowMonth=today.slice(0,7);
const shift=(m,n)=>{let [y,mo]=m.split('-').map(Number);return dateString(new Date(y,mo-1+n,1)).slice(0,7)};
const num=v=>Math.round(Number(v)*100)/100;
const total=a=>num(a.reduce((s,x)=>s+x.amount,0));
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=c=>language()==='bg'&&Object.hasOwn(bg,c)?bg[c]:c;
const monthLabel=m=>new Intl.DateTimeFormat(locale(),{month:'short'}).format(new Date(m+'-01T12:00:00'));
function emptyData(){return {currency:'EUR',budgets:{},expenses:[],categories:baseCats.slice(),limits:{}}}
function normalize(v){
 if(!v||!Array.isArray(v.expenses)||!v.budgets||typeof v.budgets!=='object'||Array.isArray(v.budgets))throw Error(t('Невалиден архив.'));
 if(!['EUR','BGN','USD','GBP'].includes(v.currency))throw Error(t('Неподдържана валута.'));
 const budgets={},limits={},cats=new Set(baseCats),ids=new Set();
 const validMonth=m=>/^\d{4}-(0[1-9]|1[0-2])$/.test(m);
 for(const [m,b] of Object.entries(v.budgets)){if(!validMonth(m)||!(b===null||(typeof b==='number'&&Number.isFinite(b)&&b>=0)))throw Error(t('Невалиден месечен бюджет.'));if(b!==null)budgets[m]=num(b)}
 const expenses=v.expenses.map(x=>{if(!x||typeof x.id!=='string'||!x.id||ids.has(x.id)||typeof x.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x.date)||!Number.isFinite(Date.parse(x.date+'T12:00:00'))||dateString(new Date(x.date+'T12:00:00'))!==x.date||typeof x.amount!=='number'||!Number.isFinite(x.amount)||x.amount<=0||num(x.amount)<=0||typeof x.category!=='string'||!x.category.trim())throw Error(t('Невалиден или дублиран разход.'));ids.add(x.id);cats.add(x.category);return {id:x.id,date:x.date,amount:num(x.amount),category:x.category,description:String(x.description??'')}});
 if(Array.isArray(v.categories))v.categories.forEach(c=>{if(typeof c==='string'&&c.trim())cats.add(c)});
 for(const [m,ls] of Object.entries(v.limits||{})){if(!validMonth(m)||!ls||typeof ls!=='object')continue;limits[m]=Object.fromEntries(Object.entries(ls).filter(([c,b])=>cats.has(c)&&typeof b==='number'&&Number.isFinite(b)&&b>0).map(([c,b])=>[c,num(b)]))}
 return {currency:v.currency,budgets,expenses,categories:[...cats],limits};
}
let data, loadedRaw=null, lastGood=null, blocked=false;
function recovery(message){blocked=true;document.querySelector('main').hidden=true;document.querySelector('.nav').hidden=true;$('recovery').hidden=false;$('recoveryMessage').textContent=message;$('rawBackup').onclick=()=>{try{const raw=localStorage.getItem(KEY);if(raw===null){alert(t('Няма локални данни.'));return}download('my-budget-original-'+today+'.json',raw,'application/json')}catch{alert(t('Локалните данни не са достъпни.'))}};$('reloadApp').onclick=()=>location.reload()}
try{loadedRaw=localStorage.getItem(KEY);data=loadedRaw===null?emptyData():normalize(JSON.parse(loadedRaw));lastGood=JSON.stringify(data)}catch{recovery(t('Наличните записи не могат да се прочетат безопасно. Не са променяни. Запази оригиналния файл преди следващи действия.'));return}
let month=nowMonth,view='home',editing=null,pending=null;
function toast(message){$('toast').textContent=message;$('toast').classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').classList.remove('visible'),2800)}
function persist(){try{
 if(blocked)throw Error(t('Записването е спряно.'));
 if(localStorage.getItem(KEY)!==loadedRaw){data=JSON.parse(lastGood);recovery(t('Бюджетът е променен в друг прозорец. Презареди, за да не презапишеш по-нови данни.'));return false}
 const serialized=JSON.stringify(data);localStorage.setItem(KEY,serialized);loadedRaw=serialized;lastGood=serialized;window.dispatchEvent(new Event('budget-data-changed'));return true;
 }catch{data=JSON.parse(lastGood);toast(t('Не може да се запише. Предишните данни са запазени. Изтегли архив.'));return false}}
function money(x){return new Intl.NumberFormat(locale(),{style:'currency',currency:data.currency,minimumFractionDigits:2}).format(x)}
const rec=(m=month)=>data.expenses.filter(x=>x.date.slice(0,7)===m).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
function days(m=month){const [y,mo]=m.split('-').map(Number);return new Date(y,mo,0).getDate()}
function color(c){const i=data.categories.indexOf(c);return colors[(i<0?9:i)%colors.length]}
function summary(m=month){const spent=total(rec(m)),budget=data.budgets[m]||0,remaining=num(budget-spent),count=m<nowMonth?0:m>nowMonth?days(m):days(m)-Number(today.slice(-2))+1;return{spent,budget,remaining,count,percent:budget?spent/budget*100:0,daily:count?Math.max(remaining,0)/count:0}}
function cats(m=month){const map=new Map();for(const x of rec(m))map.set(x.category,num((map.get(x.category)||0)+x.amount));return [...map.entries()].sort((a,b)=>b[1]-a[1])}
function row(x){return '<button class="row" data-expense="'+safe(x.id)+'" aria-label="'+safe(t('Редактирай'))+' '+safe(x.description||label(x.category))+'"><span class="badge" style="color:'+color(x.category)+'">'+safe(icons[x.category]||'◇')+'</span><span class="detail"><strong>'+safe(x.description||label(x.category))+'</strong><small>'+safe(label(x.category))+' · '+safe(new Intl.DateTimeFormat(locale(),{day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(x.date+'T12:00:00')))+'</small></span><span class="money">−'+safe(money(x.amount))+'</span></button>'}
function catRow(c,t,spent,limit){const ratio=limit?t/limit*100:spent?t/spent*100:0;return '<div class="row"><span class="badge" style="color:'+color(c)+'">'+safe(icons[c]||'◇')+'</span><span class="detail"><strong>'+safe(label(c))+'</strong><small>'+ (limit?safe(money(t))+' / '+safe(money(limit)):safe(tr('{count}% от разходите',{count:spent?Math.round(t/spent*100):0})))+'</small><span class="cat-track"><i style="width:'+Math.min(100,ratio)+'%;background:'+(limit&&ratio>100?'#c35454':color(c))+'"></i></span></span><span class="money">'+safe(money(t))+'</span></div>'}
function fillCategories(){const old=$('category').value,filter=$('categoryFilter').value;const opts=data.categories.map(c=>'<option value="'+safe(c)+'">'+safe(label(c))+'</option>').join('');$('category').innerHTML=opts;$('categoryFilter').innerHTML='<option value="">'+safe(t('Всички категории'))+'</option>'+opts;if(data.categories.includes(old))$('category').value=old;if(data.categories.includes(filter))$('categoryFilter').value=filter;$('categoryList').innerHTML=data.categories.map(c=>'<span class="category-pill">'+safe(label(c))+'</span>').join('')}
function renderHistory(){const r=rec().filter(x=>(!$('categoryFilter').value||x.category===$('categoryFilter').value)&&(x.description+' '+label(x.category)+' '+x.date).toLocaleLowerCase().includes($('search').value.toLocaleLowerCase().trim()));$('historyTotal').textContent=t(r.length===1?'{count} запис':'{count} записа',{count:r.length})+' · '+money(total(r));$('transactions').innerHTML=r.length?r.map(row).join(''):'<p class="empty">'+safe(t('Няма разходи за този филтър.'))+'</p>'}
function render(){
 $('month').value=month;$('budget').value=data.budgets[month]??'';$('currency').value=data.currency;
 const s=summary();$('remaining').textContent=money(s.remaining);$('budgetLabel').textContent=t('от')+' '+money(s.budget);$('used').textContent=s.budget?Math.round(s.percent)+'%':'—';$('meter').style.background='conic-gradient('+(s.percent>100?'#eea38c':'#a7e8ba')+' '+Math.min(100,s.percent)+'%,#315d50 0)';$('spent').textContent=money(s.spent);$('daily').textContent=money(s.daily);$('days').textContent=s.count;
 let msg=!s.budget?t('Задай месечен бюджет, за да следиш наличността.'):s.remaining<0?t('Над бюджета си с {amount}.',{amount:money(-s.remaining)}):month<nowMonth?t('Месецът е приключил с {amount} остатък.',{amount:money(s.remaining)}):t('Разполагаш с {amount} на ден до края на месеца.',{amount:money(s.daily)});
 $('insight').innerHTML='<span aria-hidden="true">◉</span><span><b>'+(!s.budget?t('Твоят план'):s.remaining<0?t('Внимание'):t('Твоят ориентир'))+'</b><br>'+safe(msg)+'</span>';
 const cs=cats();$('distribution').innerHTML=cs.map(([c,t])=>'<span title="'+safe(label(c))+'" style="background:'+color(c)+';flex:'+t+'"></span>').join('');
 $('topCats').innerHTML=cs.length?cs.slice(0,3).map(([c,t])=>catRow(c,t,s.spent,data.limits[month]?.[c])).join(''):'<p class="empty">'+safe(t('Няма разходи за месеца.'))+'</p>';
 $('recent').innerHTML=rec().length?rec().slice(0,4).map(row).join(''):'<p class="empty">'+safe(t('Добави първия си разход.'))+'</p>';
 fillCategories();renderHistory();
 const ms=Array.from({length:6},(_,i)=>shift(month,i-5)),vals=ms.map(m=>summary(m).spent),max=Math.max(1,...vals);
 $('trend').innerHTML=ms.map((m,i)=>'<button data-month="'+m+'" class="'+(m===month?'current':'')+'"><b>'+safe(new Intl.NumberFormat(locale(),{notation:'compact',maximumFractionDigits:1}).format(vals[i]))+'</b><i style="height:'+Math.max(2,vals[i]/max*75)+'%"></i><span>'+safe(monthLabel(m))+'</span></button>').join('');
 const last=vals[4];$('compare').textContent=last?t('Спрямо предходния месец:')+' '+(s.spent>=last?'+':'−')+money(Math.abs(s.spent-last))+' ('+Math.round((s.spent-last)/last*100)+'%).':t('Няма разходи за предходния месец.');
 const ds=Array.from({length:days()},(_,i)=>total(rec().filter(x=>Number(x.date.slice(-2))===i+1))),mx=Math.max(1,...ds);
 $('dayBars').innerHTML=ds.map((v,i)=>'<i title="'+(i+1)+': '+safe(money(v))+'" style="height:'+Math.max(1,v/mx*100)+'%"></i>').join('');$('dayLegend').innerHTML='<span>1</span><span>'+days()+'</span>';
 const cm=new Map(cs);Object.keys(data.limits[month]||{}).forEach(c=>{if(!cm.has(c))cm.set(c,0)});
 $('allCats').innerHTML=cm.size?[...cm].map(([c,t])=>catRow(c,t,s.spent,data.limits[month]?.[c])).join(''):'<p class="empty">'+safe(t('Няма разпределение.'))+'</p>';
}
function show(v){view=v;document.querySelectorAll('.view').forEach(e=>e.hidden=e.id!==v);document.querySelectorAll('.nav [data-show]').forEach(e=>{e.classList.toggle('active',e.dataset.show===v);if(e.dataset.show===v)e.setAttribute('aria-current','page');else e.removeAttribute('aria-current')});window.scrollTo(0,0)}
function changeMonth(m){if(/^\d{4}-(0[1-9]|1[0-2])$/.test(m)){month=m;render()}}
function editExpense(id=null){editing=id;const x=data.expenses.find(e=>e.id===id);$('formTitle').textContent=x?t('Редактирай разход'):t('Нов разход');$('amount').value=x?.amount??'';$('date').value=x?.date??(month===nowMonth?today:month+'-01');$('category').value=x?.category??'Groceries';$('description').value=x?.description??'';$('deleteExpense').hidden=!x;$('expenseDialog').showModal()}
function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function backup(){download('my-budget-backup-'+today+'.json',JSON.stringify(data,null,2),'application/json')}
function mergeData(current,incoming){if(current.currency!==incoming.currency)throw Error(t('Валутите са различни. Не може да се обединят без преизчисление.'));const ids=new Set(current.expenses.map(x=>x.id));const fresh=incoming.expenses.filter(x=>!ids.has(x.id));const limits={...incoming.limits};for(const [m,l] of Object.entries(current.limits))limits[m]={...(limits[m]||{}),...l};return {added:fresh.length,result:{currency:current.currency,budgets:{...incoming.budgets,...current.budgets},expenses:[...current.expenses,...fresh],categories:[...new Set([...current.categories,...incoming.categories])],limits}}}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.show)show(b.dataset.show);if(b.hasAttribute('data-add'))editExpense();if(b.hasAttribute('data-expense'))editExpense(b.dataset.expense);if(b.dataset.close)$(b.dataset.close).close();if(b.dataset.month)changeMonth(b.dataset.month)});
$('prev').onclick=()=>changeMonth(shift(month,-1));$('next').onclick=()=>changeMonth(shift(month,1));$('month').onchange=e=>changeMonth(e.target.value);
$('search').oninput=renderHistory;$('categoryFilter').onchange=renderHistory;
$('budgetEdit').onclick=()=>{show('settings');$('budget').focus()};
$('saveBudget').onclick=()=>{const v=$('budget').value,amount=Number(v);if(v!==''&&(!Number.isFinite(amount)||amount<0)){toast(t('Въведи валиден бюджет.'));return}if(data.currency!==$('currency').value&&data.expenses.length&&!confirm(t('Валутата ще се промени само като обозначение; сумите няма да се преизчислят. Продължаваш ли?')))return;if(v==='')delete data.budgets[month];else data.budgets[month]=num(amount);data.currency=$('currency').value;const ok=persist();render();if(ok)toast(t('Бюджетът е запазен.'))};
$('expenseForm').onsubmit=e=>{e.preventDefault();const n=normalize({currency:data.currency,budgets:{},expenses:[{id:editing||(crypto.randomUUID?.()||String(Date.now())+'-'+Math.random().toString(36).slice(2)),amount:Number($('amount').value),date:$('date').value,category:$('category').value,description:$('description').value.trim()}]});const x=n.expenses[0];data.expenses=editing?data.expenses.map(a=>a.id===editing?x:a):[...data.expenses,x];month=x.date.slice(0,7);const ok=persist();$('expenseDialog').close();render();if(ok)toast(editing?t('Разходът е редактиран.'):t('Разходът е добавен.'));editing=null};
$('deleteExpense').onclick=()=>{if(editing&&confirm(t('Да изтрия ли този разход?'))){data.expenses=data.expenses.filter(x=>x.id!==editing);const ok=persist();$('expenseDialog').close();editing=null;render();if(ok)toast(t('Разходът е изтрит.'))}};
$('categoryForm').onsubmit=e=>{e.preventDefault();const c=$('newCategory').value.trim();if(!c||data.categories.some(x=>x.toLowerCase()===c.toLowerCase()||(Object.hasOwn(bg,x)?bg[x]:x).toLowerCase()===c.toLowerCase())){toast(t('Категорията вече съществува.'));return}data.categories.push(c);$('newCategory').value='';const ok=persist();render();if(ok)toast(t('Категорията е добавена.'))};
$('limitEdit').onclick=()=>{$('limitsFields').innerHTML=data.categories.map((c,i)=>'<label for="limit'+i+'">'+safe(label(c))+'</label><input id="limit'+i+'" type="number" min="0" step=".01" inputmode="decimal" value="'+(data.limits[month]?.[c]??'')+'" placeholder="'+safe(t('Без лимит'))+'">').join('');$('limitDialog').showModal()};
$('limitForm').onsubmit=e=>{e.preventDefault();data.limits[month]=Object.fromEntries(data.categories.flatMap((c,i)=>{const a=Number($('limit'+i).value);return Number.isFinite(a)&&a>0?[[c,num(a)]]:[]}));const ok=persist();$('limitDialog').close();render();if(ok)toast(t('Лимитите са запазени.'))};
$('backup').onclick=backup;$('preBackup').onclick=backup;$('csv').onclick=()=>{const esc=v=>'"'+String(v??'').replace(/"/g,'""')+'"';download('my-budget-expenses.csv','\ufeff'+[['Date','Category','Description','Amount','Currency'],...data.expenses.map(x=>[x.date,label(x.category),x.description.replace(/^[=+\-@]/,"'$&"),x.amount,data.currency])].map(r=>r.map(esc).join(',')).join('\r\n'),'text/csv;charset=utf-8')};
$('restore').onclick=()=>$('backupFile').click();
$('backupFile').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;const raw=JSON.parse(await file.text());pending=normalize(raw);const months=new Set([...Object.keys(pending.budgets),...pending.expenses.map(x=>x.date.slice(0,7))]);$('importDetails').textContent=t(pending.expenses.length===1?'{count} разход':'{count} разхода',{count:pending.expenses.length})+' · '+t(months.size===1?'{count} месец':'{count} месеца',{count:months.size})+' · '+pending.currency+(raw.month?' · '+t('Месечен архив'):'');$('replaceImport').disabled=!!raw.month;$('replaceImport').textContent=raw.month?t('Месечният архив се обединява'):t('Замени всички данни');$('importDialog').showModal()}catch(err){pending=null;toast(err.message||t('Невалиден архив.'))}finally{e.target.value=''}};
$('mergeImport').onclick=()=>{if(!pending)return;try{const m=mergeData(data,pending);data=m.result;const ok=persist();pending=null;$('importDialog').close();render();if(ok)toast(t('Добавени {count} разхода; старите са запазени.',{count:m.added}))}catch(err){toast(err.message)}};
$('replaceImport').onclick=()=>{if(pending&&!$('replaceImport').disabled&&confirm(t('Това ще замени всички локални записи. Сигурен ли си?'))){data=pending;pending=null;const ok=persist();$('importDialog').close();render();if(ok)toast(t('Архивът е възстановен.'))}};
function theme(dark){document.body.classList.toggle('dark',dark);$('theme').textContent=dark?'☀':'☾';try{localStorage.setItem(THEME,dark?'1':'0')}catch{}}
let dark=false;try{dark=localStorage.getItem(THEME)==='1'}catch{}theme(dark);$('theme').onclick=()=>theme(!document.body.classList.contains('dark'));
window.addEventListener('budget-language-changed',()=>{if(blocked)return;const b=$('budget').value,c=$('currency').value;render();$('budget').value=b;$('currency').value=c;$('toast').classList.remove('visible')});
render();
window.budgetBackupData=()=>blocked?null:JSON.parse(JSON.stringify(data));
window.dispatchEvent(new Event('budget-ready'));
function refreshDate(){const old=nowMonth;today=dateString(new Date());nowMonth=today.slice(0,7);if(month===old)month=nowMonth;if(!blocked&&localStorage.getItem(KEY)!==loadedRaw){recovery(t('Намерени са по-нови записи в друг прозорец. Презареди приложението.'));return}if(!blocked)render()}
window.addEventListener('storage',e=>{if(e.key===KEY&&e.newValue!==loadedRaw)recovery(t('Бюджетът е променен в друг прозорец. Презареди приложението.'));});window.addEventListener('pageshow',refreshDate);window.addEventListener('focus',refreshDate);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDate()});
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
})();
