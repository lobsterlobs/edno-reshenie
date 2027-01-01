// HTML на админ панела (вход + табло). Без външни библиотеки и шрифтове.
const CSS = `
:root{--ink:#12172B;--signal:#F2542D;--lil:#B9C0D9;--mist:#EEF1F7;--line:#D9DFEA;--slate:#4A5170;--paper:#fff}
*{box-sizing:border-box}body{margin:0;font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--mist);color:var(--ink)}
header{background:var(--ink);color:#fff;padding:14px max(16px,env(safe-area-inset-left))}
header .in{max-width:1180px;margin:auto;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
header b{font-size:17px;letter-spacing:.03em}header a{color:var(--lil);margin-left:auto}
main{max-width:1180px;margin:auto;padding:20px max(16px,env(safe-area-inset-left)) 60px;display:grid;gap:18px}
.bar{display:flex;flex-wrap:wrap;gap:8px;align-items:end;background:#fff;padding:14px;border-radius:12px}
.bar label{display:grid;gap:3px;font-size:13px;color:var(--slate)}
input,select,button,.btn{font:inherit;padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:#fff;color:var(--ink)}
button,.btn{cursor:pointer;text-decoration:none}button.p{background:var(--ink);color:#fff;border-color:var(--ink)}
.chips{display:flex;gap:6px;flex-wrap:wrap}.chips button[aria-pressed=true]{background:var(--ink);color:#fff}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}
.kpi{background:#fff;border-radius:12px;padding:14px}.kpi span{display:block;font-size:13px;color:var(--slate)}.kpi b{font-size:28px;font-variant-numeric:tabular-nums}
.kpi.main{border-top:4px solid var(--signal)}
.card{background:#fff;border-radius:12px;padding:16px;min-width:0}.card h2{font-size:17px;margin:0 0 10px}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,520px),1fr));gap:18px}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:6px 4px;border-bottom:1px solid var(--line);vertical-align:top}
td.n,th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}td small{color:var(--slate)}
.wrapx{overflow-x:auto}.note{font-size:13px;color:var(--slate)}.empty{color:var(--slate);padding:8px 0}
svg text{font:11px system-ui;fill:var(--slate)}.legend{display:flex;gap:14px;font-size:13px;color:var(--slate)}.legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px}
.reach{border-left:4px solid var(--signal)}
.dt{position:relative;display:block}.dt input[type=text]{width:136px;padding-right:34px;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%2312172B' stroke-width='1.6'%3E%3Crect x='2' y='3' width='12' height='11' rx='1'/%3E%3Cpath d='M2 6.5h12M5 1v3M11 1v3'/%3E%3C/svg%3E") no-repeat right 10px center}
.dt input[type=date]{position:absolute;right:0;top:0;width:34px;height:100%;padding:0;border:0;opacity:0;cursor:pointer}.dt input[type=date]::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;cursor:pointer}
.gen{flex-basis:100%;margin:0;font-size:14px}
`;
export function loginPage(msg) {
  return `<!doctype html><html lang="bg"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Статистика - вход</title><style>${CSS}
form{max-width:360px;margin:12vh auto;background:#fff;padding:24px;border-radius:14px;display:grid;gap:12px}</style></head><body>
<form method="post" action="/admin/login"><b>ЕДНО РЕШЕНИЕ - статистика</b><label>Парола<br><input type="password" name="password" autocomplete="current-password" required autofocus style="width:100%"></label>
${msg ? `<p role="alert" style="color:#C93A14;margin:0">${msg}</p>` : ''}<button class="p" type="submit">Вход</button>
<p class="note">Защитен достъп само за екипа на проекта.</p></form></body></html>`;
}

export function adminPage({ siteUrl }) {
  return `<!doctype html><html lang="bg"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Статистика - ЕДНО РЕШЕНИЕ</title><style>${CSS}</style></head><body>
<header><div class="in"><b>ЕДНО РЕШЕНИЕ</b><span>Статистика на сайта</span><a href="/admin/logout">Изход</a></div></header>
<main>
<section class="bar" aria-label="Период">
  <div class="chips" role="group" aria-label="Готови периоди">
    <button type="button" data-preset="7">7 дни</button><button type="button" data-preset="30">30 дни</button>
    <button type="button" data-preset="month">Този месец</button><button type="button" data-preset="prev">Предходен месец</button>
    <button type="button" data-preset="all">Целият период</button>
  </div>
  <label for="from-t">От<span class="dt"><input type="text" id="from-t" inputmode="numeric" maxlength="10" placeholder="ДД.ММ.ГГГГ" autocomplete="off"><input type="date" id="from" tabindex="-1" aria-hidden="true"></span></label><label for="to-t">До<span class="dt"><input type="text" id="to-t" inputmode="numeric" maxlength="10" placeholder="ДД.ММ.ГГГГ" autocomplete="off"><input type="date" id="to" tabindex="-1" aria-hidden="true"></span></label>
  <label>Разбивка<select id="gran"><option value="day">по дни</option><option value="week">по седмици</option><option value="month">по месеци</option></select></label>
  <button class="p" type="button" id="go">Покажи</button>
  <p class="gen" id="gen" aria-live="polite"></p>
</section>
<section class="kpis" id="kpis" aria-live="polite"></section>
<section class="card"><h2>Във времето</h2><div class="legend"><span><i style="background:#F2542D"></i>Посещения</span><span><i style="background:#3D4BA8"></i>Преглеждания</span><span><i style="background:#B9C0D9"></i>Ангажирани преглеждания</span></div><div class="wrapx" id="chart"></div><div class="wrapx" id="ttable"></div></section>
<section class="card reach"><h2>Обхват на млади хора: как да се чете</h2>
<p class="note" id="reachtext"></p></section>
<div class="grid2">
  <section class="card"><h2>Най-посещавани материали</h2><div class="wrapx" id="pages"></div></section>
  <section class="card"><h2>Интерактивни ситуации</h2><div class="wrapx" id="situations"></div></section>
  <section class="card"><h2>Преминаване между материалите</h2><div class="wrapx" id="flow"></div></section>
  <section class="card"><h2>Видео: стартирания и гледания докрай</h2><div class="wrapx" id="videos"></div></section>
  <section class="card"><h2>Източници на трафика</h2><div class="wrapx" id="sources"></div></section>
  <section class="card"><h2>Устройства</h2><div class="wrapx" id="devices"></div><h2 style="margin-top:18px">Входни страници</h2><div class="wrapx" id="landing"></div></section>
</div>
<section class="card"><h2>Експорт за отчет</h2>
<p class="note">CSV файлове (отварят се в Excel) за избрания период. Числата са обобщени по дни, без лични данни.</p>
<p><a class="btn" id="ex-daily">По дни</a> <a class="btn" id="ex-summary">Обобщение по показатели</a> <a class="btn" id="ex-all">Всички броячи</a></p>
<p class="note">Филтриран трафик: заявки от ботове, автоматизирани браузъри, чужди сайтове и невалидни данни - не влизат в числата горе. Работната версия и локалните тестове не изпращат данни изобщо.
Собственият браузър на екипа се изключва, като се отвори сайтът с <code>?er-stats=off</code> (включване отново: <code>?er-stats=on</code>).</p></section>
</main>
<script>
const SITE=${JSON.stringify(siteUrl)};
const $=(s)=>document.querySelector(s);
const fmt=(n)=>Number(n||0).toLocaleString('bg-BG');
const pct=(a,b)=>b?Math.round(a*100/b)+'%':'-';
const esc=(s)=>String(s).replace(/[&<>"]/g,(c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const iso=(d)=>d.toISOString().slice(0,10);
// Дати: вътре ГГГГ-ММ-ДД, на екрана ДД.ММ.ГГГГ (без значение какъв е езикът на браузъра).
const bg=(s)=>s.split('-').reverse().join('.');
const bgKey=(k)=>k.startsWith('седм. от ')?'седм. от '+bg(k.slice(9)):bg(k);
const stamp=(t)=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Sofia',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(t)).map(x=>[x.type,x.value]));return p.day+'.'+p.month+'.'+p.year+'&nbsp;г., '+p.hour+':'+p.minute+'&nbsp;ч.';};
const syncDates=()=>{for(const k of ['from','to'])$('#'+k+'-t').value=bg($('#'+k).value);};
for(const k of ['from','to']){
 $('#'+k).addEventListener('change',()=>{if(!$('#'+k).value)$('#'+k).value=today();syncDates();});
 $('#'+k+'-t').addEventListener('change',()=>{const m=$('#'+k+'-t').value.trim().match(/^([0-9]{1,2})[.]([0-9]{1,2})[.]([0-9]{4})$/);
  if(m){const v=m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'),d=new Date(v+'T12:00:00Z');if(!isNaN(d)&&iso(d)===v)$('#'+k).value=v;}syncDates();});
 $('#'+k+'-t').addEventListener('keydown',(e)=>{if(e.key==='Enter'){e.target.blur();$('#go').click();}});
}
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Sofia'}).format(new Date());
let titles={};
fetch('/admin/titles').then(r=>r.ok?r.json():{}).then(j=>{titles=j||{};if(last)render(last)}).catch(()=>{});
const GROUPS=[['Търсачки',/(^|\\.)(google\\.|bing\\.com|duckduckgo\\.com|yandex\\.|yahoo\\.|ecosia\\.org|startpage\\.com|search\\.brave\\.com)/],
['AI асистенти',/(chatgpt\\.com|openai\\.com|perplexity\\.ai|claude\\.ai|gemini\\.google\\.com|copilot\\.microsoft\\.com|you\\.com|poe\\.com|deepseek\\.com)/],
['Социални мрежи',/(instagram\\.com|facebook\\.com|fb\\.com|tiktok\\.com|youtube\\.com|youtu\\.be|^t\\.co$|x\\.com|twitter\\.com|linkedin\\.com|reddit\\.com|pinterest\\.|snapchat\\.com|threads\\.net)/]];
function group(v){if(v==='direct')return 'Директно / приложения без източник';if(v.startsWith('utm:'))return 'Кампании (utm)';for(const [g,re] of GROUPS)if(re.test(v))return g;return 'Други сайтове';}
const DEV={mobile:'Телефон',tablet:'Таблет',desktop:'Компютър'};
function bucket(day,g){if(g==='day')return day;if(g==='month')return day.slice(0,7);const d=new Date(day+'T12:00:00Z');const wd=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-wd);return 'седм. от '+iso(d);}
function preset(p){const t=today();const d=new Date(t+'T12:00:00Z');let f=t,to=t;
 if(p==='7'){d.setUTCDate(d.getUTCDate()-6);f=iso(d);} else if(p==='30'){d.setUTCDate(d.getUTCDate()-29);f=iso(d);}
 else if(p==='month'){f=t.slice(0,8)+'01';} else if(p==='prev'){d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-1);f=iso(d);const e=new Date(d);e.setUTCMonth(e.getUTCMonth()+1);e.setUTCDate(0);to=iso(e);} else if(p==='all'){f='2000-01-01';}
 $('#from').value=f;$('#to').value=to;syncDates();document.querySelectorAll('[data-preset]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.preset===p));load();}
document.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>preset(b.dataset.preset));
$('#go').onclick=()=>{document.querySelectorAll('[data-preset]').forEach(b=>b.setAttribute('aria-pressed','false'));load();};
$('#gran').onchange=()=>last&&render(last);
let last=null;
async function load(){const q='from='+$('#from').value+'&to='+$('#to').value;
 for(const k of ['daily','summary','all'])$('#ex-'+k).href='/admin/export?kind='+k+'&'+q;
 const r=await fetch('/admin/api?'+q);if(r.status===401){location.reload();return;}last=await r.json();render(last);}
function table(head,rows,empty){if(!rows.length)return '<p class="empty">'+(empty||'Няма данни за периода.')+'</p>';
 return '<table><thead><tr>'+head.map((h,i)=>'<th'+(i?' class="n"':'')+'>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((c,i)=>'<td'+(i?' class="n"':'')+'>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>';}
const title=(p)=>titles[p]?esc(titles[p])+'<br><small>'+esc(p)+'</small>':esc(p);
function render(d){
 const tot={};for(const r of d.daily)tot[r.metric]=(tot[r.metric]||0)+r.n;
 if(d.from==='2000-01-01'&&d.firstDay){$('#from').value=d.firstDay;syncDates();}
 $('#gen').innerHTML='Справката е генерирана на <b>'+stamp(d.generated)+'</b>';
 const K=[['visit','Посещения','main'],['pv','Преглеждания на страници'],['engaged','Ангажирани преглеждания'],['sstart','Започнати ситуации'],['sdone','Завършени ситуации'],['next','Преминавания към друг материал'],['vstart','Стартирани видеа'],['vdone','Видеа, гледани докрай'],['filtered','Филтриран автоматичен трафик']];
 $('#kpis').innerHTML=K.map(([m,l,c])=>'<div class="kpi '+(c||'')+'"><span>'+l+'</span><b>'+fmt(tot[m])+'</b></div>').join('');
 // време
 const g=$('#gran').value,B={};for(const r of d.daily){const k=bucket(r.day,g);(B[k]||={})[r.metric]=((B[k]||{})[r.metric]||0)+r.n;}
 const keys=Object.keys(B).sort();const max=Math.max(1,...keys.map(k=>Math.max(B[k].pv||0,B[k].visit||0)));
 const bw=Math.max(14,Math.min(48,Math.floor(900/Math.max(1,keys.length)))),H=180,W=Math.max(600,keys.length*bw+40);
 let svg='<svg width="'+W+'" height="'+(H+40)+'" role="img" aria-label="Посещения и преглеждания във времето">';
 keys.forEach((k,i)=>{const x=30+i*bw,v=B[k],h=(n)=>Math.round((n||0)/max*H);
  svg+='<rect x="'+x+'" y="'+(H-h(v.pv))+'" width="'+(bw*.42)+'" height="'+h(v.pv)+'" fill="#3D4BA8"><title>'+bgKey(k)+': '+fmt(v.pv)+' преглеждания</title></rect>';
  svg+='<rect x="'+(x+bw*.42)+'" y="'+(H-h(v.visit))+'" width="'+(bw*.42)+'" height="'+h(v.visit)+'" fill="#F2542D"><title>'+bgKey(k)+': '+fmt(v.visit)+' посещения</title></rect>';
  svg+='<rect x="'+x+'" y="'+(H-h(v.engaged))+'" width="'+(bw*.42)+'" height="2" fill="#B9C0D9"><title>'+bgKey(k)+': '+fmt(v.engaged)+' ангажирани</title></rect>';
  if(keys.length<=16||i%Math.ceil(keys.length/12)===0){const s=bg(k.replace('седм. от ',''));svg+='<text x="'+x+'" y="'+(H+16)+'">'+esc(s.slice(0,-4))+'<tspan x="'+x+'" dy="13">'+s.slice(-4)+'</tspan></text>';}});
 svg+='<line x1="28" x2="'+W+'" y1="'+H+'" y2="'+H+'" stroke="#D9DFEA"/><text x="0" y="10">'+fmt(max)+'</text></svg>';
 $('#chart').innerHTML=keys.length?svg:'<p class="empty">Няма данни за периода.</p>';
 $('#ttable').innerHTML=keys.length?table(['Период','Посещения','Преглеждания','Ангажирани','Започнати ситуации','Завършени ситуации','Стартирани видеа','Видеа докрай'],keys.map(k=>[esc(bgKey(k)),fmt(B[k].visit),fmt(B[k].pv),fmt(B[k].engaged),fmt(B[k].sstart),fmt(B[k].sdone),fmt(B[k].vstart),fmt(B[k].vdone)])):'';
 // разрези
 const by=(m,dim)=>d.dims.filter(r=>r.metric===m&&r.dim===dim);
 const eng=Object.fromEntries(by('engaged','path').map(r=>[r.val,r.n]));
 $('#pages').innerHTML=table(['Страница','Преглеждания','Ангажирани','Дял'],by('pv','path').slice(0,40).map(r=>[title(r.val),fmt(r.n),fmt(eng[r.val]),pct(eng[r.val]||0,r.n)]));
 const sd=Object.fromEntries(by('sdone','situation').map(r=>[r.val,r.n])),sn=Object.fromEntries(by('next','situation').map(r=>[r.val,r.n]));
 $('#situations').innerHTML=table(['Ситуация','Започнати','Завършени','Дял','Към друг'],by('sstart','situation').map(r=>[title('/situacii/'+r.val+'/'),fmt(r.n),fmt(sd[r.val]),pct(sd[r.val]||0,r.n),fmt(sn[r.val])]));
 const SEC={'situacii':'Ситуация','vaprosi-i-otgovori':'Въпрос','video':'Видео','narachnik':'Наръчник','resursi':'Визуализация','pomogni-na-priyatel':'Помогни на приятел'};
 $('#flow').innerHTML=table(['От > към','Пъти'],by('next','flow').map(r=>[r.val.split('>').map(x=>SEC[x]||esc(x)).join(' > '),fmt(r.n)]));
 const done=Object.fromEntries(by('vdone','video').map(r=>[r.val,r.n]));
 $('#videos').innerHTML=table(['Видео','Стартирания','Докрай (90%+)','Дял'],by('vstart','video').map(r=>[titles['video:'+r.val]?esc(titles['video:'+r.val]):esc(r.val),fmt(r.n),fmt(done[r.val]),pct(done[r.val]||0,r.n)]));
 const G={};for(const r of by('visit','source')){const k=group(r.val);(G[k]||=[0,[]]);G[k][0]+=r.n;G[k][1].push(r);}
 $('#sources').innerHTML=table(['Източник','Посещения','Дял'],Object.entries(G).sort((a,b)=>b[1][0]-a[1][0]).map(([k,[n,l]])=>['<b>'+k+'</b>'+(k==='Директно / приложения без източник'?'':'<br><small>'+l.slice(0,6).map(r=>esc(r.val.replace(/^utm:/,''))+' ('+fmt(r.n)+')').join(', ')+'</small>'),fmt(n),pct(n,tot.visit)]));
 const dv=Object.fromEntries(by('pv','device').map(r=>[r.val,r.n]));
 $('#devices').innerHTML=table(['Устройство','Посещения','Преглеждания','Дял на посещенията'],by('visit','device').map(r=>[DEV[r.val]||esc(r.val),fmt(r.n),fmt(dv[r.val]),pct(r.n,tot.visit)]));
 $('#landing').innerHTML=table(['Входна страница','Посещения'],by('visit','landing').slice(0,15).map(r=>[title(r.val),fmt(r.n)]));
 $('#reachtext').innerHTML='<b>Посещения</b> ('+fmt(tot.visit)+') броят идванията на сайта отвън. <b>Преглеждания</b> ('+fmt(tot.pv)+') броят всяка отворена страница. <b>Ангажирани преглеждания</b> ('+fmt(tot.engaged)+') са страници, на които човекът е останал поне 30 секунди, стигнал е до края или е изгледал видео докрай. <b>Видеа докрай</b> ('+fmt(tot.vdone)+') са гледания на поне 90%.<br><br>Сайтът не използва бисквитки, идентификатори и отпечатъци, затова <b>не може да преброи уникални хора и не знае възрастта им</b>. Един човек може да направи няколко посещения, а едно устройство да се ползва от няколко души. За отчета „обхванати млади хора“ ангажираните преглеждания и гледанията докрай са най-близкият цифров показател, но се представят като оценка на ангажирания контакт, а не като брой лица.';
}
preset('30');
</script></body></html>`;
}
