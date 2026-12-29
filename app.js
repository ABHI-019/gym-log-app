'use strict';
const $=s=>document.querySelector(s),DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const iso=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const day=s=>new Date(s+'T12:00'),ago=n=>{const d=new Date();d.setDate(d.getDate()-n);return iso(d)};
const monday=s=>{const d=day(s);d.setDate(d.getDate()-(d.getDay()+6)%7);return iso(d)};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
let db,S=[],meas=[],prog=structuredClone(PROGRAM),cur=null,view='home',open=null,range=30,pick='';
let pref={start:monday(iso()),intro:true,backup:0};
try{Object.assign(pref,JSON.parse(localStorage.pref||'{}'))}catch{}
const savePref=()=>{try{localStorage.pref=JSON.stringify(pref)}catch{}};

// ---------- storage ----------
const openDB=()=>new Promise((ok,no)=>{const r=indexedDB.open('gymlog',1);r.onupgradeneeded=()=>{r.result.createObjectStore('sessions',{keyPath:'id'});r.result.createObjectStore('kv')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const tx=(store,fn)=>new Promise((ok,no)=>{const t=db.transaction(store,'readwrite'),r=fn(t.objectStore(store));t.oncomplete=()=>ok(r?.result);t.onerror=t.onabort=()=>no(t.error)});
const fail=e=>alert('Could not save. Free some storage and try again. '+(e?.message||''));
function save(){if(!cur)return;cur.updated=Date.now();const i=S.findIndex(s=>s.id===cur.id);i<0?S.push(cur):S[i]=cur;return tx('sessions',o=>o.put(structuredClone(cur))).catch(fail)}
const put=(k,v)=>tx('kv',o=>o.put(v,k)).catch(fail);

// ---------- programme ----------
const week=(d=iso())=>Math.floor(Math.round((day(monday(d))-day(pref.start))/864e5)/7)+1;
function plan(dow,date){return !prog[dow]?[]:prog[dow].ex.split('\n').filter(x=>x.trim()).map(l=>{const [name,n,lo,hi,rest,tr,m,unit='reps']=l.split('|');
 const cut=pref.intro&&week(date)<=2&&['quads','hamstrings','glutes','calves'].includes(m);
 return{name,base:name,n:Math.max(1,(+n||1)-(cut?1:0)),lo:+lo||0,hi:+hi||0,rest:+rest||0,tr:tr||'',m:m||'other',unit}})}
const hist=()=>S.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.start-a.start);
const filled=e=>e.skip?[]:e.sets.filter(s=>+s.r>0);
function prevOf(name,s){return hist().filter(x=>x.id!==s.id&&x.date<=s.date&&(x.date<s.date||x.start<s.start)).map(x=>({date:x.date,e:x.ex.find(e=>e.name.toLowerCase()===name.toLowerCase()&&filled(e).length)})).find(x=>x.e)}
const newEx=(p,s)=>{const e={...p,sets:[],rir:'',note:'',why:'',done:false,skip:false,clean:false},v=prevOf(p.name,s);
 for(let i=0;i<p.n;i++)e.sets.push({w:v?filled(v.e)[i]?.w??filled(v.e).at(-1).w:'',r:''});return e};
function start(dow,date,copy){const s={id:uid(),date,day:dow,name:prog[dow]?.name||'Extra workout',ex:[],notes:'',done:false,start:Date.now(),end:0};
 s.ex=copy?copy.ex.map(e=>({...structuredClone(e),done:false,skip:false,clean:false,rir:'',note:'',why:'',sets:e.sets.map(x=>({w:x.w,r:''}))})):plan(dow,date).map(p=>newEx(p,s));
 cur=s;save();go('work')}
const text=e=>filled(e).map(s=>`${s.w!==''?s.w+' kg × ':''}${s.r}${e.unit==='reps'?'':' '+e.unit}`).join(', ');
function verdict(e,p){if(!filled(e).length||filled(e).length<filled(p).length)return'';
 const f=x=>[Math.max(...filled(x).map(s=>+s.w||0)),filled(x).reduce((a,s)=>a+ +s.r,0)],[a,b]=f(e),[c,d]=f(p),k=a-c||b-d;return k>0?'Improved':k<0?'Regressed':'Maintained'}
// Double progression: every planned set at the top of range, clean, at or above target RIR
const ready=e=>e.unit==='reps'&&e.clean&&e.rir!==''&&+e.rir>=(parseInt(e.tr)||0)&&filled(e).length>=e.n&&filled(e).every(s=>+s.r>=e.hi);

// ---------- views ----------
const summary=s=>`${s.ex.filter(e=>filled(e).length).length} exercises, ${s.ex.reduce((a,e)=>a+filled(e).length,0)} sets${s.end?', '+Math.round((s.end-s.start)/60000)+' min':''}`;
const btn=(a,label,extra='',cls='')=>`<button class="${cls}" data-a="${a}" ${extra}>${label}</button>`;
const V={
home(){const d=new Date(),dow=d.getDay(),t=iso(),p=plan(dow,t),s=S.find(x=>x.date===t&&x.day===dow),mon=monday(t),last=hist().find(x=>x.done);
 const done=s?s.ex.filter(e=>e.done||e.skip).length:0,pct=s?.done?100:s&&s.ex.length?Math.round(done/s.ex.length*100):0;
 const days=[1,2,3,4,5,6,0].map(n=>`<div><i class="${S.some(x=>x.done&&x.day===n&&monday(x.date)===mon)?'on':''}"></i>${DAYS[n].slice(0,3)}</div>`).join('');
 return`<p>${d.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'})}, week ${week()}</p><h1>${prog[dow]?DAYS[dow]+': '+esc(prog[dow].name):'Rest day'}</h1>
 <p>${p.length} exercises, ${pct}% complete</p>${p.length?btn('startToday',s&&!s.done?'Resume workout':'Start workout','','go big'):''}
 ${Date.now()-pref.backup>6048e5&&S.length?`<section><p>Your data lives only on this phone. Back it up.</p>${btn('json','Export backup')}</section>`:''}
 <h2>This week</h2><div class="week">${days}</div><h2>Last workout</h2><p>${last?`${esc(last.name)}, ${last.date}. ${summary(last)}`:'Nothing logged yet.'}</p>
 <div class="row">${btn('go','History','data-v="hist"')}${btn('go','Progress','data-v="prog"')}</div>`},
work(){if(!cur){const n=new Date().getDay();return`<h1>Log a workout</h1><p>Pick a date and session, including missed ones.</p><div class="row"><input type="date" id="date" value="${iso()}" max="${iso()}"><select id="dow">${[1,2,3,4,5,6,0].map(i=>`<option value="${i}" ${i===n?'selected':''}>${DAYS[i]}: ${esc(prog[i]?.name||'Extra')}</option>`).join('')}</select></div>${btn('startPick','Start workout','','go big')}`}
 return`<h1>${esc(cur.name)}</h1><div class="row"><input type="date" data-f="date" value="${cur.date}" max="${iso()}"></div><p>${summary(cur)}. Stop for joint pain or numbness.</p>`+
 cur.ex.map((e,i)=>{const p=prevOf(e.name,cur),v=p&&verdict(e,p.e);return`<section class="${e.done?'done':e.skip?'skip':''}" data-i="${i}"><h3>${esc(e.name)}</h3><p>${e.n} × ${e.lo}–${e.hi} ${e.unit}, RIR ${esc(e.tr)}, rest ${e.rest}s</p>
 <input data-f="name" value="${esc(e.name)}" aria-label="Exercise actually performed">
 <p>${p?`Last (${p.date}): ${esc(text(p.e))}${v?'. <b>'+v+'</b>':''}${ready(p.e)?'<br><b>Add the smallest load step today.</b>':''}`:'No previous session.'}</p>
 ${e.sets.map((s,j)=>`<div class="set"><span>${j+1}</span><input type="number" inputmode="decimal" min="0" step="any" data-f="w" data-j="${j}" value="${s.w}" placeholder="kg"><input type="number" inputmode="numeric" min="0" data-f="r" data-j="${j}" value="${s.r}" placeholder="${p&&filled(p.e)[j]?filled(p.e)[j].r:e.unit}">${btn('delSet','×',`data-j="${j}" aria-label="Remove set"`)}</div>`).join('')}
 <div class="row">${btn('addSet','Add set')}${e.rest?btn('rest',`Rest ${e.rest}s`):''}<input type="number" min="0" max="10" data-f="rir" value="${e.rir}" placeholder="RIR" style="width:80px"></div>
 <div class="row"><label><input type="checkbox" data-f="clean" ${e.clean?'checked':''}> Clean form</label>${btn('done',e.done?'Undo done':'Done','','go')}${btn('skip',e.skip?'Unskip':'Skip')}</div>
 <div class="row"><input data-f="note" value="${esc(e.note)}" placeholder="Notes">${e.skip?`<p>Skipped: ${esc(e.why)}</p>`:''}</div></section>`}).join('')+
 `<div class="row">${btn('addEx','Add exercise')}</div><h2>Workout notes</h2><textarea data-f="notes" rows="3" placeholder="Pain, fatigue, sleep, recovery">${esc(cur.notes)}</textarea>${btn('finish','Finish workout','','go big')}<div class="row">${btn('close','Save for later')}${btn('del','Delete workout')}</div>`},
prog(){const from=range?ago(range-1):'',L=hist().filter(s=>s.date>=from).reverse(),names=[...new Set(S.flatMap(s=>s.ex.filter(e=>filled(e).some(x=>+x.w>0)).map(e=>e.name)))];
 if(!names.includes(pick))pick=names[0]||'';
 const pts=L.flatMap(s=>s.ex.filter(e=>e.name===pick&&filled(e).length).map(e=>[s.date,Math.max(...filled(e).map(x=>+x.w||0))]));
 const all=S.flatMap(s=>s.ex.filter(e=>e.name===pick).flatMap(filled)),mw=Math.max(0,...all.map(x=>+x.w||0)),mr=Math.max(0,...all.filter(x=>+x.w===mw).map(x=>+x.r)),orm=Math.max(0,...all.filter(x=>x.r<=12).map(x=>x.w*(1+x.r/30)));
 const vol={};['chest','back','shoulders','arms','quads','hamstrings','glutes','calves','abs'].forEach(m=>vol[m]=0);
 S.filter(s=>monday(s.date)===monday(iso())).forEach(s=>s.ex.forEach(e=>{if(e.m in vol)vol[e.m]+=filled(e).length}));
 const weeks={};L.filter(s=>s.done&&prog[s.day]).forEach(s=>(weeks[monday(s.date)]??=new Set).add(s.day));
 const mon=S.filter(s=>s.done&&s.date.slice(0,7)===iso().slice(0,7)).length;let due=0;for(let i=1;i<=new Date().getDate();i++){const d=iso().slice(0,8)+String(i).padStart(2,'0');if(d>=pref.start&&prog[day(d).getDay()])due++}
 const first=day(monday(ago(28)));const heat=[...Array(35)].map((_,i)=>{const d=new Date(first);d.setDate(d.getDate()+i);const k=iso(d);return`<i title="${k}" class="${S.some(s=>s.done&&s.date===k)?'on':''}"></i>`}).join('');
 const M=meas.filter(m=>m.date>=from);
 return`<h1>Progress</h1><div class="row">${[[7,'7 days'],[30,'30 days'],[90,'3 months'],[0,'All']].map(([n,l])=>btn('range',l,`data-n="${n}"`,range===n?'go':'')).join('')}</div>
 <h2>Strength (top set, kg)</h2><select data-f="pick">${names.map(n=>`<option ${n===pick?'selected':''}>${esc(n)}</option>`).join('')}</select>${line(pts)}
 <p>Records: ${mw} kg, ${mr} reps at that load${/pull|chin|dip/i.test(pick)?' (added weight)':orm?`, estimated 1RM ${orm.toFixed(1)} kg`:''}. ${S.filter(s=>s.done).length} workouts in total.</p>
 <h2>Sets this week</h2>${Object.entries(vol).map(([m,n])=>`<div class="bar"><span>${m}</span><span><b style="width:${Math.min(100,n*7)}%"></b></span><span>${n}</span></div>`).join('')}
 <h2>Consistency</h2><p>This month: ${due?Math.min(100,Math.round(mon/due*100)):0}% (${mon} of ${due})</p>${Object.entries(weeks).map(([w,d])=>`<p>Week of ${w}: ${d.size} of ${Object.keys(prog).length}</p>`).join('')}<div class="heat">${heat}</div><small>Last five weeks, Monday first</small>
 <h2>Body</h2><div class="row"><input id="bw" type="number" step="any" placeholder="Weight kg"><input id="waist" type="number" step="any" placeholder="Waist cm"><input id="bf" type="number" step="any" placeholder="Body fat % (optional)">${btn('meas','Save measurements','','go')}</div>
 <p>Weight (kg)</p>${line(M.filter(m=>m.bw).map(m=>[m.date,m.bw]))}<p>Waist (cm)</p>${line(M.filter(m=>m.waist).map(m=>[m.date,m.waist]))}`},
hist(){if(open){const s=S.find(x=>x.id===open);if(s)return`<h1>${esc(s.name)}</h1><p>${s.date}. ${summary(s)}</p>${s.ex.map(e=>`<section><h3>${esc(e.name)}</h3><p>${e.skip?'Skipped: '+esc(e.why):esc(text(e))||'Not logged'}${e.rir!==''?', RIR '+esc(e.rir):''}</p><p>${esc(e.note)}</p></section>`).join('')}<p>${esc(s.notes)}</p><div class="row">${btn('edit','Edit','','go')}${btn('copy','Repeat today')}${btn('back','Back')}</div>`}
 return`<h1>History</h1>${hist().map(s=>`<section><h3>${esc(s.name)}${s.done?'':' (unfinished)'}</h3><p>${s.date}. ${summary(s)}. ${esc(s.notes)}</p>${btn('view','Open',`data-id="${esc(s.id)}"`)}</section>`).join('')||'<p>Your first logged workout will appear here.</p>'}`},
set(){return`<h1>Settings</h1><h2>Backup</h2><div class="row">${btn('json','Export JSON','','go')}${btn('csv','Export CSV')}</div><p>Import a JSON backup</p><input type="file" id="file" accept=".json,application/json">
 <h2>Introductory phase</h2><label><input type="checkbox" data-f="intro" ${pref.intro?'checked':''}> One fewer lower-body set in weeks 1–2</label><p>Week 1 starts on</p><input type="date" data-f="start" value="${pref.start}">
 <h2>Weekly programme</h2><p>One exercise per line: name | sets | min | max | rest | RIR | muscle | unit</p>${[1,2,3,4,5,6,0].map(i=>`<p>${DAYS[i]}</p><input id="n${i}" value="${esc(prog[i]?.name)}" placeholder="Rest"><textarea id="x${i}" rows="5" wrap="off">${esc(prog[i]?.ex)}</textarea>`).join('')}
 <div class="row">${btn('saveProg','Save programme','','go')}${btn('origProg','Restore original')}</div><h2>Reset</h2>${btn('reset','Erase all data')}`}};
function line(p){if(!p.length)return'<p>No data in this range yet.</p>';const y=p.map(x=>+x[1]),a=Math.min(...y),b=Math.max(...y),X=i=>p.length<2?180:20+i*320/(p.length-1),Y=v=>b===a?70:110-(v-a)/(b-a)*80;
 return`<svg viewBox="0 0 360 140"><polyline fill="none" stroke="#f2a900" stroke-width="3" points="${y.map((v,i)=>X(i)+','+Y(v))}"/>${y.map((v,i)=>`<circle cx="${X(i)}" cy="${Y(v)}" r="4" fill="#f2a900"><title>${p[i][0]}: ${v}</title></circle>`).join('')}<text x="8" y="16">${a}–${b}, latest ${y.at(-1)}</text><text x="8" y="132">${p[0][0]}</text><text x="352" y="132" text-anchor="end">${p.at(-1)[0]}</text></svg>`}
function render(){const y=scrollY;$('#v').innerHTML=V[view]();scrollTo(0,y);document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.v===view))}
function go(v){view=v;open=null;render();scrollTo(0,0)}

// ---------- backup ----------
function download(name,data,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e4)}
function exportJSON(){download(`gymlog-${iso()}.json`,JSON.stringify({app:'gymlog',version:1,sessions:S,measurements:meas,program:prog,settings:pref}),'application/json');pref.backup=Date.now();savePref()}
function exportCSV(){const q=v=>'"'+String(v??'').replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"';
 const rows=[['date','workout','exercise','set','weight_kg','reps_or_amount','unit','rir','notes']];
 hist().forEach(s=>s.ex.forEach(e=>filled(e).forEach((x,i)=>rows.push([s.date,s.name,e.name,i+1,x.w,x.r,e.unit,e.rir,e.note]))));
 download(`gymlog-${iso()}.csv`,rows.map(r=>r.map(q).join(',')).join('\n'),'text/csv')}
const num=v=>v===''||(Number.isFinite(+v)&&+v>=0);
const valid=d=>d?.app==='gymlog'&&d.version===1&&Array.isArray(d.sessions)&&Array.isArray(d.measurements)&&d.program&&typeof d.settings==='object'&&
 Object.values(d.program).every(p=>typeof p?.name==='string'&&typeof p.ex==='string')&&d.measurements.every(m=>/^\d{4}-\d\d-\d\d$/.test(m.date))&&
 d.sessions.every(s=>typeof s.id==='string'&&/^\d{4}-\d\d-\d\d$/.test(s.date)&&Array.isArray(s.ex)&&s.ex.every(e=>typeof e.name==='string'&&num(e.rir)&&Array.isArray(e.sets)&&e.sets.every(x=>num(x.w)&&num(x.r))));
async function importJSON(file){let d;try{d=JSON.parse(await file.text())}catch{}if(!valid(d))return alert('That is not a valid Gym Log backup. Nothing was changed.');
 const replace=confirm(`Backup has ${d.sessions.length} workouts.\nOK: REPLACE everything on this phone.\nCancel: choose merge instead.`);
 if(replace){if(!confirm('Replace all current data? A safety copy downloads first.'))return;exportJSON();await tx('sessions',o=>o.clear())}
 else if(!confirm('Merge? Only missing workouts are added.'))return;
 const have=new Set(replace?[]:S.map(s=>s.id));await tx('sessions',o=>{d.sessions.filter(s=>!have.has(s.id)).forEach(s=>o.put(s))});
 if(replace){meas=d.measurements;await put('program',d.program);Object.assign(pref,d.settings);savePref()}
 else meas=[...meas,...d.measurements.filter(m=>!meas.some(x=>x.date===m.date))].sort((a,b)=>a.date.localeCompare(b.date));
 await put('meas',meas);await load();alert('Import complete.');go('hist')}

// ---------- events ----------
let until=0;setInterval(()=>{if(!until)return;const s=Math.ceil((until-Date.now())/1000),t=$('#timer');t.textContent=s>0?`Rest ${s}s (tap to stop)`:'Rest over';if(s<=0){navigator.vibrate?.(500);until=0;setTimeout(()=>t.hidden=!until,3000)}},500);
$('#timer').onclick=()=>{until=0;$('#timer').hidden=true};
const A={
go:b=>go(b.dataset.v),
startToday(){const t=iso(),n=new Date().getDay(),s=S.find(x=>x.date===t&&x.day===n&&!x.done);s?(cur=s,go('work')):start(n,t)},
startPick(){const d=$('#date').value,n=+$('#dow').value;if(!d||d>iso())return alert('Pick today or a past date.');const s=S.find(x=>x.date===d&&x.day===n);s?(cur=s,go('work')):start(n,d)},
addSet:(b,e)=>e.sets.push({w:e.sets.at(-1)?.w??'',r:''}),
delSet:(b,e)=>{const x=e.sets[b.dataset.j];if(!x.r||confirm('Remove this logged set?'))e.sets.splice(b.dataset.j,1)},
done:(b,e)=>{e.done=!e.done;e.skip=false},
skip:(b,e)=>{if(e.skip)return e.skip=false;const why=prompt('Why are you skipping it?');if(why!==null){e.skip=true;e.done=false;e.why=why}},
rest:(b,e)=>{const n=+prompt('Rest seconds',e.rest);if(n>0){until=Date.now()+n*1000;$('#timer').hidden=false}},
addEx(){const name=prompt('Exercise name')?.trim();if(!name)return;const m=prompt('Muscle: chest, back, shoulders, arms, quads, hamstrings, glutes, calves, abs, other','other')||'other';cur.ex.push(newEx({name,base:'',n:3,lo:8,hi:12,rest:90,tr:'2',m:m.trim().toLowerCase(),unit:'reps'},cur))},
async finish(){if(!cur.ex.some(e=>filled(e).length))return alert('Log at least one set first.');cur.done=true;cur.end||=Date.now();cur.ex.forEach(e=>{if(filled(e).length&&!e.skip)e.done=true});await save();cur=null;go('home')},
async close(){await save();cur=null;go('home')},
async del(){if(!confirm('Delete this workout permanently?'))return;const id=cur.id;await tx('sessions',o=>o.delete(id));S=S.filter(s=>s.id!==id);cur=null;go('hist')},
view:b=>{open=b.dataset.id;render();scrollTo(0,0)},back:()=>{open=null},
edit(){cur=S.find(s=>s.id===open);go('work')},
copy(){const s=S.find(x=>x.id===open),t=iso();start(s.day,t,s)},
range:b=>{range=+b.dataset.n},
async meas(){const m={date:iso()};for(const k of['bw','waist','bf']){const v=+$('#'+k).value;if(v>0&&v<400)m[k]=v}if(Object.keys(m).length<2)return alert('Enter at least one measurement.');const old=meas.find(x=>x.date===m.date);meas=meas.filter(x=>x!==old).concat({...old,...m});await put('meas',meas)},
json:()=>exportJSON(),csv:exportCSV,
async saveProg(){const p={};for(let i=0;i<7;i++){const ex=$('#x'+i).value.trim();if(!ex)continue;if(!ex.split('\n').every(l=>{const a=l.split('|');return a[0]&&a[1]>0&&a[2]>=0&&+a[3]>=+a[2]}))return alert(DAYS[i]+': check name, sets and rep range.');p[i]={name:$('#n'+i).value.trim()||DAYS[i],ex}}prog=p;await put('program',p);alert('Programme saved. Past workouts are unchanged.')},
async origProg(){if(!confirm('Restore the original programme?'))return;prog=structuredClone(PROGRAM);await put('program',prog)},
async reset(){if(prompt('Type ERASE to delete all workouts and settings')!=='ERASE')return;await tx('sessions',o=>o.clear());await tx('kv',o=>o.clear());localStorage.removeItem('pref');location.reload()}};
document.addEventListener('click',async ev=>{const b=ev.target.closest('[data-a]');if(!b)return;const i=b.closest('[data-i]')?.dataset.i,a=b.dataset.a;
 await A[a](b,cur?.ex[i]);if(['addSet','delSet','done','skip','addEx'].includes(a))await save();if(a!=='go'&&a!=='view')render()});
// Save on every keystroke; redraw only when a field is committed
function field(t){const f=t.dataset.f;if(!f||!cur||view!=='work')return false;const e=cur.ex[t.closest('[data-i]')?.dataset.i];
 if(f==='notes')cur.notes=t.value;else if(f==='date'){if(t.value&&t.value<=iso())cur.date=t.value}else if(f==='clean')e.clean=t.checked;
 else if(f==='w'||f==='r'){const v=t.value;e.sets[t.dataset.j][f]=v===''?'':Math.min(2000,Math.max(0,+v||0))}
 else if(f==='rir')e.rir=t.value===''?'':Math.min(10,Math.max(0,+t.value||0));
 else if(f==='name'){if(t.value.trim())e.name=t.value.trim()}else e[f]=t.value;save();return true}
document.addEventListener('input',e=>field(e.target));
document.addEventListener('change',e=>{const t=e.target,f=t.dataset.f;if(t.id==='file'){if(t.files[0])importJSON(t.files[0]).catch(fail);return}
 if(f==='pick'){pick=t.value;render()}else if(f==='intro'){pref.intro=t.checked;savePref()}else if(f==='start'&&view==='set'){if(t.value){pref.start=monday(t.value);savePref();render()}}
 else if(f==='name'){field(t);render()}});
async function load(){S=await tx('sessions',o=>o.getAll());meas=await tx('kv',o=>o.get('meas'))||[];prog=await tx('kv',o=>o.get('program'))||structuredClone(PROGRAM)}
(async()=>{try{db=await openDB();await load();savePref();render();navigator.storage?.persist?.();if('serviceWorker'in navigator)navigator.serviceWorker.register('service-worker.js')}catch(e){$('#v').textContent='Storage is unavailable. Open this in Chrome, outside Incognito. '+e.message}})();
