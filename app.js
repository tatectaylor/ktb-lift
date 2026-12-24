'use strict';
{
const TYPES=['Full body lift','Conditioning','Strength','Hypertrophy','Power','Mobility','Deload'];
const DAYS=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const DEF_DAYS={'Full body lift':['Mon','Wed','Fri'],'Conditioning':['Tue','Thu','Sat']};
const FULL={Mon:'Monday',Tue:'Tuesday',Wed:'Wednesday',Thu:'Thursday',Fri:'Friday',Sat:'Saturday',Sun:'Sunday'};
const MUSCLES=['Chest','Back','Shoulders','Arms','Legs','Glutes','Core','Full body'];
const INTS=['Light','Moderate','Hard','Max effort'];
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}}};
const tap=()=>{try{navigator.vibrate&&navigator.vibrate(8)}catch(e){}};

let sb=null,me=null,P={},G=[],gid=null,M=[],W=[],S=[],L=[],canWrite=false,view='home',chan=null,loaded=false;
const filt={day:null,type:null,muscle:new Set(),int:null,q:''};
let editW=null,editS=null,selLoc=null;

// ---------- helpers ----------
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>ymd(new Date());
const pdate=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const dayOf=s=>DAYS[(pdate(s).getDay()+6)%7];
const ftime=t=>{if(!t)return '';let [h,m]=t.split(':').map(Number);const ap=h>=12?'PM':'AM';h=h%12||12;return h+(m?':'+pad(m):'')+' '+ap};
const rel=s=>{const t=today();if(s===t)return 'Today';const diff=Math.round((pdate(s)-pdate(t))/864e5);if(diff===1)return 'Tomorrow';return pdate(s).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})};
const maps=a=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(a);
const wById=id=>W.find(w=>w.id===id);
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove('on'),2400)};
const upcoming=()=>S.filter(s=>s.date>=today()).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
const tagLine=w=>[(w.days||[]).join('/'),w.type,w.intensity,...(w.muscles||[])].filter(Boolean).map(esc).join(' · ');
const addrOf=s=>s.address||(L.find(l=>l.name===s.location)||{}).address||'';
const created=w=>Date.parse(w.created_at)||0;
const group=()=>G.find(g=>g.id===gid);
const okPhoto=p=>typeof p==='string'&&p.startsWith('data:image/jpeg;base64,')?p:'';
const avatar=(p,size)=>{const ph=okPhoto(p?.photo);return `<span class="av" style="width:${size}px;height:${size}px;font-size:${size*.42}px">${ph?`<img alt="" src="${ph}">`:esc(((p?.name||p?.email||'?').trim()[0]||'?').toUpperCase())}</span>`};
function countdown(s){if(!s)return '';const [y,m,d]=s.date.split('-').map(Number),[h,mi]=s.time.split(':').map(Number);const ms=new Date(y,m-1,d,h,mi)-new Date();
  if(ms<=0&&ms>-2*36e5)return 'Happening now';if(ms<=0)return '';const mins=Math.round(ms/6e4);if(mins<60)return `Starts in ${mins} min`;if(mins<24*60)return `Starts in ${Math.floor(mins/60)}h ${mins%60}m`;const days=Math.round(ms/864e5);return `In ${days} day${days>1?'s':''}`}
function oops(err,fallback){console.error(err);const m=String(err?.message||'');toast(/row-level security|permission/i.test(m)?'You need to be in this group to do that':m&&m.length<80?m:(fallback||'Something went wrong. Try again.'))}

// ---------- workout text parser ----------
// Round/circuit headers: "4 rounds (rest 1:30) of:", "3 sets:", "12 min AMRAP", "EMOM 10", "For time:" ...
const HDR=/^(?:\d+\s*(?:rounds?|rnds?|rds?|sets?)\b|\d+\s*(?:min(?:ute)?s?|')\s*(?:amrap|emom|on the clock)\b|amrap\b|emom\b|e\d+mom\b|every\s+\d|for\s+time\b|rft\b|tabata\b|circuit\b|chipper\b|death\s+by\b)/i;
const UNIT='cal(?:orie)?s?|m|meters?|metres?|km|mi|miles?|yd|yds|yards?|ft|feet|sec|secs|seconds?|s|min|mins|minutes?|reps?|lbs?|kg|x';
const QTY=new RegExp(`^(\\d+(?:[.:]\\d+)?(?:\\s*[x×]\\s*\\d+)?(?:\\s*(?:${UNIT})\\b\\.?)?)\\s+(?!(?:arm|leg|hand|handed|side|sided)\\b)([A-Za-z].*)$`,'i');
const ABBR=/\b(kb|db|bb|rdl|ohp|sl|ghd|hspu|t2b|ttb|c2b|du|dus|rkb|wb|bj|amrap|emom)\b/gi;
const cap=s=>s.replace(ABBR,m=>m.toUpperCase()).replace(/^[a-z]/,c=>c.toUpperCase());
// hide text inside (...) and "1:30"-style times so we only split on the "real" separators
const mask=s=>s.replace(/\([^)]*\)/g,m=>'_'.repeat(m.length)).replace(/\d:\d/g,'___');
function topSplit(s,re){const m=mask(s),out=[];let i=0;for(const x of m.matchAll(re)){out.push(s.slice(i,x.index));i=x.index+x[0].length}out.push(s.slice(i));return out.map(x=>x.trim()).filter(Boolean)}
function split(t){
  t=t.replace(/\s+/g,' ').trim();
  const m=[...mask(t).matchAll(/\s+[-\u2010-\u2015\u2212:]\s+/g)].pop();
  if(m&&m.index>0)return{name:t.slice(0,m.index).trim(),rx:t.slice(m.index+m[0].length).trim()};
  let q=t.match(QTY);if(q)return{name:cap(q[2]),rx:q[1]};            // "15 cal ski" -> Ski / 15 cal
  q=t.match(/^(.+?)\s+(\d+\s*[x×]\s*\d.*)$/i);if(q)return{name:q[1],rx:q[2]}; // "Bench 3x8" -> Bench / 3x8
  return{name:t,rx:''};
}
// "4 rounds (rest 1:30 between rounds) of : - 15 cal ski, 15 kb swing" -> header + inline items
function header(t){
  const mm=mask(t).match(/\s*(?:\bof\b\s*:?|:|\s[-\u2013\u2014]\s)\s*/i);
  let hd=t,rest='';if(mm){hd=t.slice(0,mm.index);rest=t.slice(mm.index+mm[0].length)}
  hd=hd.replace(/\(\s+/g,'(').replace(/\s+\)/g,')').replace(/\s*(?:\bof)?\s*:?\s*$/i,'').trim();
  rest=rest.replace(/^[-\u2010-\u2015\u2212\u2022*\s]+/,'');
  return{hd,items:rest?topSplit(rest,/\s*(?:,|;|\s\+\s|\s\/\s|\s[-\u2013\u2014]\s)\s*/g).map(split):[]};
}
// "Block A with 155# bar": a labelled heading whose moves sit on the lines below it
const BLK=/^(?:block|part|section|station)\s+(?:[A-Z]|\d+)\b/i;
const NUMBERED=/^\d+\s*[).:]+\s*\.?\s*\S/;
// Is lines[i] a heading for the lines under it, rather than a move that just wrapped?
function heads(lines,i,t){
  const a=lines[i+1]||'',b=lines[i+2]||'';
  if(!a||NUMBERED.test(a)||HDR.test(a))return false;
  if(BLK.test(t)||/^A\s*[).:]/.test(a))return true;
  return !split(t).rx&&QTY.test(a)&&QTY.test(b);                // two or more "100 DL" lines in a row
}
const LETTERS='ABCDEFGHIJKLMNOP';
function parse(text){
  const out={title:'',warm:[],intro:'',blocks:[],extra:[]};let last=null,cur=null,auto=false;
  const add=(b,x)=>{x.l=LETTERS[b.items.length]||'Z';b.items.push(x);return x};
  const newHdr=(n,t)=>{const h=header(t);cur={n:n||String(out.blocks.length+1),hd:h.hd,items:[]};out.blocks.push(cur);h.items.forEach(x=>last=add(cur,x));if(!h.items.length)last=null};
  const heading=(n,t)=>{cur={n:n||String(out.blocks.length+1),hd:t.replace(/\s*:$/,''),items:[]};out.blocks.push(cur);last=null};
  // "For time" with only numbered blocks after it describes the whole workout, so it isn't a block itself
  const liftIntro=n=>{const b=out.blocks[0];if(out.blocks.length===1&&b.hd&&!b.items.length&&(auto||+n<=+b.n||b.n==='0')){out.intro=b.hd;out.blocks=[]}};
  const lines=String(text||'').split('\n').map(x=>x.trim()).filter(Boolean);
  for(let i=0;i<lines.length;i++){
    const t=lines[i];let m;
    if(HDR.test(t)){auto=!out.blocks.length;newHdr('',t)}
    else if(BLK.test(t)&&heads(lines,i,t)){liftIntro(1);heading('',t)}
    else if(m=t.match(/^[-\u2010-\u2015\u2212\u2043\u2022\u00b7\u25cf\u25e6\u25aa*~>]+\s*(.+)$/)){
      if(HDR.test(m[1]))newHdr('',m[1]);
      else if(cur&&cur.hd&&/^rest\b/i.test(m[1]))cur.hd+=` · ${m[1].replace(/\s*:$/,'')}`;
      else if(cur&&cur.hd)last=add(cur,split(m[1]));
      else{last=split(m[1]);out.warm.push(last)}}
    else if(m=t.match(/^(\d+)\s*[).:]+\s*\.?\s*(.+)$/)){
      liftIntro(m[1]);
      if(HDR.test(m[2]))newHdr(m[1],m[2]);
      else if(heads(lines,i,m[2]))heading(m[1],m[2]);
      else{last={l:'A',...split(m[2])};cur={n:m[1],items:[last]};out.blocks.push(cur)}}
    else if(cur&&(m=t.match(/^([A-Za-z])\s*[).:]+\s*\.?\s*(.+)$/))){last={...split(m[2]),l:m[1].toUpperCase()};cur.items.push(last)}
    else if(cur&&cur.hd&&/^rest\b/i.test(t))cur.hd+=` · ${t.replace(/\s*:$/,'')}`;
    else if(cur&&cur.hd)topSplit(t,/\s*[,;]\s*/g).forEach(x=>last=add(cur,split(x)));
    else if(!out.title&&!out.warm.length&&!out.blocks.length)out.title=t;
    else if(!out.blocks.length&&/^warm[- ]?up:?$/i.test(t)){}
    else if(!out.blocks.length){last=split(t);out.warm.push(last)}
    else if(last){const j=(last.rx?last.name+' - '+last.rx:last.name)+' '+t;Object.assign(last,split(j))}
    else out.extra.push(t);
  }
  return out;
}
function fmt(w,home){
  const p=parse(w.exercises);let h='';const id=esc(w.id);
  const ed=(k,a,b)=>canWrite?` data-ei="${id}|${k}|${a}|${b}" role="button" tabindex="0"`:'';
  if(p.extra.length)h+=`<p class="meta">${p.extra.map(esc).join('<br>')}</p>`;
  if(p.warm.length)h+=`<h4>Warm-up</h4><div class="blks">${p.warm.map((x,i)=>`<div class="blk wb"><div class="num">${i+1}</div><div><div class="ex"${ed('w',i,0)}><span class="n">${esc(x.name)}</span><span class="rx">${esc(x.rx)}</span></div></div></div>`).join('')}</div>`;
  if(p.blocks.length)h+=`<h4>Workout</h4>${p.intro?`<p class="intro">${esc(p.intro)}</p>`:''}<div class="blks">`+p.blocks.map((b,bi)=>`<div class="blk"><div class="num">${esc(b.n)}</div><div>${b.hd?`<div class="ss hd">${esc(b.hd)}</div>`:b.items.length>1?`<div class="ss">${b.items.length===2?'Superset':'Circuit'}</div>`:''}${b.items.map((x,ii)=>`<div class="ex"${ed('b',bi,ii)}><span>${b.items.length>1||b.hd?`<span class="l">${esc(x.l)}</span>`:''}<span class="n">${esc(x.name)}</span></span><span class="rx">${esc(x.rx)}</span></div>`).join('')}</div></div>`).join('')+'</div>';
  if(!p.warm.length&&!p.blocks.length&&w.exercises)h=`<p class="raw">${esc(w.exercises)}</p>`;
  return h;
}
function serialize(p){
  const line=x=>x.rx?`${x.name} - ${x.rx}`:x.name;const out=[];
  if(p.title)out.push(p.title,'');
  if(p.extra.length)out.push(...p.extra,'');
  if(p.warm.length)out.push(...p.warm.map(x=>'- '+line(x)),'');
  if(p.intro)out.push(p.intro,'');
  for(const b of p.blocks){if(b.hd)out.push(b.n+'). '+b.hd,...b.items.map(x=>x.l+'). '+line(x)),'');else out.push(...b.items.map((x,i)=>(i?x.l:b.n)+'). '+line(x)),'')}
  return out.join('\n').trim();
}
let editEx=null;
function openEx(key){
  const [wid,k,a,b]=key.split('|');const w=wById(wid);if(!w)return;const p=parse(w.exercises);
  const it=k==='w'?p.warm[+a]:p.blocks[+a]?.items[+b];if(!it)return;
  editEx={w,p,k,a:+a,b:+b};const f=$('#fe');f.name.value=it.name;f.rx.value=it.rx;
  $('#de-h').textContent=k==='w'?'Edit warm-up move':'Edit exercise';arm2(false);$('#de').showModal();
}
function arm2(on){const b=$('#de-del');b.dataset.armed=on?'1':'';b.textContent=on?'Tap again to remove':'Remove'}
async function saveEx(remove){
  const {w,p,k,a,b}=editEx;const f=$('#fe');
  if(k==='w'){if(remove)p.warm.splice(a,1);else p.warm[a]={name:f.name.value.trim(),rx:f.rx.value.trim()}}
  else{const items=p.blocks[a].items;if(remove){items.splice(b,1);if(!items.length)p.blocks.splice(a,1);else items.forEach((x,i)=>x.l='ABCDEFGH'[i])}else items[b]={...items[b],name:f.name.value.trim(),rx:f.rx.value.trim()}}
  const exercises=serialize(p);
  const {data,error}=await sb.from('workouts').update({exercises,updated_at:new Date().toISOString()}).eq('id',w.id).select().single();
  if(error)return oops(error);W=[...W.filter(x=>x.id!==data.id),data];renderAll();$('#de').close();toast(remove?'Removed':'Saved');
}
$('#fe').addEventListener('submit',e=>{if(e.submitter?.value!=='save')return;e.preventDefault();if(!$('#fe').name.value.trim())return $('#fe').name.focus();saveEx(false)});
$('#de-del').addEventListener('click',()=>{if(!$('#de-del').dataset.armed)return arm2(true);saveEx(true)});
document.addEventListener('click',e=>{const r=e.target.closest('[data-ei]');if(r){e.preventDefault();e.stopPropagation();tap();openEx(r.dataset.ei)}},true);
function groupText(s){const w=wById(s.workout_id);let t=`${rel(s.date)} ${ftime(s.time)} @ ${s.location}`;if(s.note)t+=`\n${s.note}`;if(w)t+=`\n\n${w.exercises||w.title}`;return t}

const PIN='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>';
const CLK='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const CHEV='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>';

// ---------- render ----------
function noGroup(){return `<div class="empty" style="margin-top:30px"><b>Join your crew</b>Create a group and invite your friends, or join one with an invite code.<div class="acts" style="margin-top:18px"><button class="btn pri" data-act="newgroup">Create a group</button><button class="btn" data-act="joingroup">Join with a code</button></div></div>`}
let tbaPick=false,tbaQ='',resetArm=false;
let locOpen=false,attachTo=null,tbaOpen=false,tbaText='',hd=today(),rt=today();
const dayS=()=>S.filter(s=>s.date===hd).sort((a,b)=>a.time.localeCompare(b.time))[0];
const lastS=()=>[...S].sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at)))[0];
async function ensureS(patch){const n=dayS();const ts={updated_at:new Date().toISOString()};
  const q=n?sb.from('sessions').update({...patch,...ts}).eq('id',n.id)
    :sb.from('sessions').insert({group_id:gid,date:hd,time:lastS()?.time||'17:30',location:lastS()?.location||L[0]?.name||'TBA',address:'',workout_id:null,note:'',...patch,...ts});
  const {data,error}=await q.select().single();if(error)throw error;S=[...S.filter(x=>x.id!==data.id),{...data,time:String(data.time).slice(0,5)}];return data}
function goDay(k,dir){if(!k||k===hd)return;hd=k;locOpen=false;tbaOpen=false;tbaPick=false;tbaQ='';tbaText='';resetArm=false;tap();renderHome();const v=$('#v-home');v.classList.remove('sl','sr');void v.offsetWidth;v.classList.add(dir<0?'sr':'sl')}
const shift=(k,n)=>{const d=pdate(k);d.setDate(d.getDate()+n);return ymd(d)};
const CLIP='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="3" width="8" height="4" rx="1"/><path d="M16 5h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2"/></svg>';
const LIST='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>';
const DICE='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>';
function dayFit(){const dy=dayOf(hd),type=Object.keys(DEF_DAYS).find(k=>DEF_DAYS[k].includes(dy));return w=>(w.days||[]).includes(dy)||(type&&w.type===type)}
function pickList(){const fit=dayFit(),q=tbaQ.trim().toLowerCase();
  let list=[...W].sort((a,b)=>(fit(b)-fit(a))||created(b)-created(a));
  if(q)list=list.filter(w=>(w.title+' '+w.exercises+' '+(w.type||'')).toLowerCase().includes(q));
  return `<input class="f" id="tba-q" placeholder="Search saved workouts" value="${esc(tbaQ)}" autocomplete="off"><div class="plist">${list.map(w=>`<button class="pitem" data-pickw="${esc(w.id)}"><b>${esc(w.title)}</b><small>${tagLine(w)}</small></button>`).join('')||'<div class="meta" style="text-align:center;padding:10px">No matches</div>'}</div>`}
async function attachW(id,msg){try{await ensureS({workout_id:id});tbaOpen=false;tbaPick=false;tbaQ='';tbaText='';renderAll();toast(msg)}catch(err){oops(err)}}
async function quickPost(text,sid){
  text=(text||'').trim();if(!text)return toast('Nothing to paste yet');
  const p=parse(text);if(!p.blocks.length&&!p.warm.length)return toast("That doesn't look like a workout");
  const dy=dayOf(hd);
  const type=Object.keys(DEF_DAYS).find(k=>DEF_DAYS[k].includes(dy))||'Full body lift';
  const row={group_id:gid,title:p.title||p.intro||p.blocks[0]?.hd||'Untitled workout',type,intensity:'Moderate',muscles:[],days:[dy],exercises:text,notes:'',updated_at:new Date().toISOString()};
  try{const {data,error}=await sb.from('workouts').insert(row).select().single();if(error)throw error;W=[...W,data];
    await ensureS({workout_id:data.id});
    tbaOpen=false;tbaText='';renderAll();toast('Workout posted')}catch(err){oops(err)}
}
function locPanel(n,w){
  if(!locOpen)return '';
  const cur=n?.location;const addr=n?addrOf(n):'';
  return `<div class="fpanel">${L.map(l=>`<button class="chip" data-hloc="${esc(l.name)}" aria-pressed="${l.name===cur}">${esc(l.name)}</button>`).join('')}${canWrite?`<button class="chip" data-act="newloc" data-wid="${esc(w?.id||'')}">+ New</button>`:''}${addr?`<a class="chip" href="${maps(addr)}" target="_blank" rel="noopener">Open in Maps</a>`:''}</div>`;
}
function renderHome(){
  const el=$('#v-home');if(!loaded)return;
  if(!gid){el.innerHTML=noGroup();return}
  const n=dayS();
  const cdOK=hd>=today();
  const w=n?wById(n.workout_id):null;
  const locBtn=`<button class="pill" data-act="locsel" aria-expanded="${locOpen}">${PIN}<span>${esc(n?n.location:'Location')}</span>${CHEV}</button>`;
  const timeBtn=n?`<button class="pill" ${canWrite?`data-es="${esc(n.id)}"`:'tabindex="-1" style="cursor:default"'}>${CLK}<span>${esc(ftime(n.time))}</span></button>`:`<button class="pill" ${canWrite?'data-ns=""':'tabindex="-1" style="cursor:default"'}>${CLK}<span>Set time</span></button>`;
  const t=today(),df=Math.round((pdate(hd)-pdate(t))/864e5);
  const big=df===0?'Today':df===1?'Tomorrow':df===-1?'Yesterday':FULL[dayOf(hd)];
  const small=pdate(hd).toLocaleDateString(undefined,{weekday:df>=-1&&df<=1?'long':undefined,month:'short',day:'numeric'});
  const nav=`<div class="dnav"><button class="dar" data-act="dprev" aria-label="Previous day">‹</button><button class="dlab" data-act="dtoday"${df?'':' tabindex="-1"'}><b>${esc(big)}</b><small>${esc(small)}${df?' · tap for today':''}</small></button><button class="dar" data-act="dnext" aria-label="Next day">›</button></div>`;
  let h=`<div class="pills">${locBtn}${timeBtn}</div>${locPanel(n,w)}${nav}`;
  const cd=n&&cdOK?countdown(n):'';
  h+=`<div class="eyebrow" id="cd">${cd?`<span class="live"></span><span>${esc(cd)}</span>`:''}</div>`;
  const tba=!canWrite?`<div class="empty" style="margin-top:20px"><b>Workout</b>The workout hasn't been posted yet.</div>`
    :tbaOpen?`<div class="empty tba open" style="margin-top:20px"><b>${w?'Change workout':'Workout'}</b>${W.length?`<div class="two"><button class="btn" data-act="tbapick" aria-pressed="${tbaPick}">${LIST}Saved</button><button class="btn" data-act="tbarand">${DICE}Random</button></div>`:''}${tbaPick?pickList():''}<textarea class="f" id="tba-t" rows="7" placeholder="Paste or type the workout
Day 3
- Plate RDL 2x10
1). Bench - 4x6
B). Row - 3x10">${esc(tbaText)}</textarea><div class="two"><button class="btn" data-act="tbacancel">Cancel</button><button class="btn pri" data-act="tbapost">Post</button></div></div>`
    :`<button class="empty tba" data-act="tba" style="margin-top:20px;width:100%"><b>Workout</b>Paste, type, pick or randomize<span class="tplus">+</span></button>`;
  h+=w&&!tbaOpen?`${fmt(w,1)}${w.notes?`<p class="note">${esc(w.notes)}</p>`:''}`:(!canWrite&&!n?`<div class="empty" style="margin-top:20px"><b>Nothing set</b>No lift on this day yet.</div>`:tba);
  if(n?.note)h+=`<p class="note">${esc(n.note)}</p>`;
  if(n)h+=`<div class="row" style="margin-top:22px"><button class="btn sm" data-copy="${esc(n.id)}">Copy for group text</button>${w&&canWrite&&!tbaOpen?`<button class="btn sm" data-act="tba">Change workout</button>`:''}</div>`;
  if(canWrite)h+=`<div class="two savelift">${n?`<button class="btn" data-es="${esc(n.id)}">Edit</button>`:`<button class="btn" data-ns="">Edit</button>`}<button class="btn pri" data-act="savelift">Save lift</button></div>`;
  if(canWrite&&n)h+=resetArm?`<div class="rconf"><span>Clear this day's location, time and workout? Saved workouts stay in Workouts.</span><div class="two"><button class="btn" data-act="resetno">Cancel</button><button class="btn danger" data-act="resetyes">Yes, reset</button></div></div>`:`<button class="btn ghost resetb" data-act="reset">Reset day</button>`;
  el.innerHTML=h;
}
setInterval(()=>{const c=$('#cd');if(!c||view!=='home')return;if(today()!==rt){if(hd===rt)hd=today();rt=today();return renderHome()}const t=countdown(dayS());c.innerHTML=t?`<span class="live"></span><span>${esc(t)}</span>`:''},30000);

let openF=null;
const FILTERS=[['day','Day',DAYS,'fd'],['type','Type',TYPES,'ft'],['muscle','Muscle',MUSCLES,'fm'],['int','Intensity',INTS,'fi']];
function chips(){
  const val=k=>k==='muscle'?[...filt.muscle]:(filt[k]?[filt[k]]:[]);
  $('#fp').innerHTML=FILTERS.map(([k,l])=>{const v=val(k);return `<button class="fpill ${v.length?'set':''}" data-fo="${k}" aria-expanded="${openF===k}">${v.length?esc(l+': '+(v.length>1?v.length+' picked':v[0])):l}${CHEV}</button>`}).join('');
  const f=FILTERS.find(x=>x[0]===openF);const pan=$('#fpan');pan.hidden=!f;
  if(f){const v=val(f[0]);pan.innerHTML=f[2].map(t=>`<button class="chip" data-${f[3]}="${t}" aria-pressed="${v.includes(t)}">${t}</button>`).join('')}
}
function renderWorkouts(){
  chips();const el=$('#wlist');if(!loaded){el.innerHTML='<div class="sk" style="height:76px;margin-bottom:10px"></div><div class="sk" style="height:76px"></div>';return}
  if(!gid){el.innerHTML=noGroup();return}
  const q=filt.q.toLowerCase().trim();
  const list=W.filter(w=>(!filt.day||(w.days||[]).includes(filt.day))&&(!filt.type||w.type===filt.type)&&(!filt.int||w.intensity===filt.int)&&[...filt.muscle].every(m=>(w.muscles||[]).includes(m))&&(!q||(w.title+' '+(w.exercises||'')+' '+(w.notes||'')).toLowerCase().includes(q))).sort((a,b)=>created(b)-created(a));
  const any=filt.day||filt.type||filt.int||filt.muscle.size||q;
  el.innerHTML=(canWrite?`<button class="addw" data-act="addworkout"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg><span><b>Add a workout</b><small>Paste it like the group text, then tag it</small></span></button>`:'')+`<div class="row meta" style="margin-bottom:10px;justify-content:space-between">${list.length} of ${W.length} workouts${any?'<button class="btn ghost sm" data-clear style="height:30px">Clear filters</button>':''}</div>`+
  (list.length?list.map(w=>`<details class="card"><summary><div><h3>${esc(w.title)}</h3><div class="meta" style="margin-top:4px">${tagLine(w)}</div></div>${CHEV}</summary><div class="body">${fmt(w)}${w.notes?`<p class="note">${esc(w.notes)}</p>`:''}
    <div class="row w" style="margin-top:14px"><button class="btn pri sm" data-ns="${esc(w.id)}">Schedule this</button><button class="btn sm" data-ew="${esc(w.id)}">Edit</button></div></div></details>`).join('')
  :`<div class="empty"><b>${W.length?'No matches':'No workouts yet'}</b>${W.length?'Try a different filter.':canWrite?'Tap + to add the first one.':''}</div>`);
}

let armed=null;
function renderMe(){
  const el=$('#v-me');if(!loaded)return;
  const nm=P.name||'';const ph=okPhoto(P.photo);
  const stat=(l,k,u,ph,im)=>`<label class="stat"><small>${l}</small><span class="sv"><input class="pin" data-pf="${k}" style="width:${Math.max(String(P[k]||ph).length,2)+.4}ch" value="${esc(P[k]||'')}" placeholder="${ph}" maxlength="10"${im?` inputmode="${im}"`:''} enterkeyhint="done" autocomplete="off">${u?`<em>${u}</em>`:''}</span></label>`;
  let h=`<div class="prof"><div class="avwrap"><button class="ava" id="ava" aria-label="Change photo">${ph?`<img alt="Your photo" src="${ph}">`:`<i>${esc((nm.trim()[0]||'?').toUpperCase())}</i>`}</button><span class="cam"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></span></div>
  <input class="pname" data-pf="name" value="${esc(nm)}" placeholder="Add your name" maxlength="40" enterkeyhint="done" autocomplete="off"></div>
  <div class="stats" style="margin-top:8px">${stat('Height','height','',"5'11\"",'')}${stat('Weight','bw','lb','–','decimal')}</div>`;
  // groups
  h+=`<h4 style="margin-top:36px">Groups</h4>`;
  if(G.length){
    h+=`<div class="glist">`+G.map(g=>`<button class="grow" data-gsel="${esc(g.id)}" aria-pressed="${g.id===gid}"><span class="gname">${esc(g.name)}</span><span class="meta">${g.role==='leader'?'Leader':'Member'}</span><span class="radio"></span></button>`).join('')+`</div>`;
    const g=group();
    if(g){
      const lead=g.role==='leader';
      h+=`<div class="card gcard"><div class="up"><div><h3>${esc(g.name)}</h3><div class="meta">${M.length} member${M.length===1?'':'s'}</div></div><button class="btn pri sm" data-act="invite">Invite</button></div>
      <div class="codebox"><span class="meta">Invite code</span><b>${esc(g.invite_code)}</b><button class="btn ghost sm" data-act="copycode">Copy link</button></div>
      <div class="mlist">${M.map(m=>{const p=m.profile||{};const self=m.user_id===me.id;const key=m.user_id;
        return `<div class="mrow">${avatar(p,40)}<div class="mtxt"><b>${esc(p.name||(self?'You':'New member'))}${self&&p.name?' <span class="meta">(you)</span>':''}</b><span class="meta">${m.role==='leader'?'Leader':'Member'}</span></div>
        ${lead&&!self?`<div class="mact"><button class="btn ghost sm" data-role="${esc(key)}">${m.role==='leader'?'Make member':'Make leader'}</button><button class="btn ghost sm danger" data-kick="${esc(key)}">${armed===key?'Confirm':'Remove'}</button></div>`:''}</div>`}).join('')}</div>
      <div class="row" style="margin-top:12px">${lead?`<button class="btn ghost sm" data-act="newcode">New invite code</button>`:''}<button class="btn ghost sm danger" data-act="leave">${armed==='leave'?'Tap again to leave':'Leave group'}</button></div></div>`;
    }
  }
  h+=`<div class="two" style="margin-top:12px"><button class="btn" data-act="newgroup">+ Create group</button><button class="btn" data-act="joingroup">Join with code</button></div>
  <p class="meta" style="font-size:12px;text-align:center;color:var(--dim);margin-top:28px">No login needed: this phone remembers you. If you delete the app or switch phones, rejoin with your group's invite code.</p>`;
  el.innerHTML=h;
}
function renderAll(){renderHome();renderWorkouts();renderMe();document.body.classList.toggle('ro',!canWrite&&!!gid)}

function show(v){view=v;for(const b of document.querySelectorAll('.tabs button'))b.setAttribute('aria-selected',b.dataset.v===v);
  for(const k of ['home','workouts','me']){const s=$('#v-'+k);if(k===v&&s.hidden){s.hidden=false;s.style.animation='none';s.offsetHeight;s.style.animation=''}else if(k!==v)s.hidden=true}
  $('#fab').style.display=v==='me'?'none':'';$('#app').scrollTo(0,0);store.set('ktb-tab',v)}
$('#tabs').addEventListener('click',e=>{const b=e.target.closest('button');if(b){tap();show(b.dataset.v)}});

// ---------- data ----------
async function loadGroups(){
  const {data,error}=await sb.from('group_members').select('role, groups(id,name,invite_code)').eq('user_id',me.id);
  if(error)throw error;
  G=(data||[]).filter(r=>r.groups).map(r=>({...r.groups,role:r.role})).sort((a,b)=>a.name.localeCompare(b.name));
}
async function loadMembers(){
  const {data,error}=await sb.from('group_members').select('user_id,role,joined_at').eq('group_id',gid);
  if(error)throw error;
  const ids=(data||[]).map(m=>m.user_id);
  const {data:ps}=ids.length?await sb.from('profiles').select('id,name,photo,email').in('id',ids):{data:[]};
  M=(data||[]).map(m=>({...m,profile:(ps||[]).find(p=>p.id===m.user_id)})).sort((a,b)=>(a.role===b.role?0:a.role==='leader'?-1:1)||a.joined_at.localeCompare(b.joined_at));
}
const loaders={
  workouts:async()=>{const {data,error}=await sb.from('workouts').select('*').eq('group_id',gid);if(error)throw error;W=data||[]},
  sessions:async()=>{const {data,error}=await sb.from('sessions').select('*').eq('group_id',gid).gte('date',ymd(new Date(Date.now()-60*864e5)));if(error)throw error;S=(data||[]).map(s=>({...s,time:String(s.time).slice(0,5)}))},
  locations:async()=>{const {data,error}=await sb.from('locations').select('*').eq('group_id',gid).order('created_at');if(error)throw error;L=data||[]},
  group_members:async()=>{await loadMembers();await loadGroups();canWrite=!!group()}
};
async function selectGroup(id){
  gid=id;store.set('ktb-group',id);W=[];S=[];L=[];M=[];
  if(chan){sb.removeChannel(chan);chan=null}
  if(!gid){canWrite=false;loaded=true;renderAll();return}
  canWrite=!!group();
  try{await Promise.all([loaders.workouts(),loaders.sessions(),loaders.locations(),loadMembers()])}catch(e){oops(e,"Couldn't load the group")}
  loaded=true;renderAll();
  chan=sb.channel('g-'+gid);
  for(const t of ['workouts','sessions','locations','group_members'])
    chan.on('postgres_changes',{event:'*',schema:'public',table:t,filter:'group_id=eq.'+gid},async()=>{try{await loaders[t]();renderAll();if(t==='locations'&&$('#ds').open)drawLocs()}catch(e){}});
  chan.subscribe();
}
async function boot(){
  $('#auth').hidden=true;$('#app').hidden=false;$('#tabs').hidden=false;$('#fab').hidden=false;
  let tab=store.get('ktb-tab')||'home';show(['home','workouts','me'].includes(tab)?tab:'home');
  try{
    const {data}=await sb.from('profiles').select('*').eq('id',me.id).maybeSingle();P=data||{};
    const pend=store.get('ktb-name');if(pend&&!P.name){const r=await sb.from('profiles').update({name:pend}).eq('id',me.id).select().single();if(r.data)P=r.data}store.set('ktb-name',null);
    const code=store.get('ktb-join');
    if(code){store.set('ktb-join',null);try{const {data:g,error}=await sb.rpc('join_group',{code});if(error)throw error;store.set('ktb-group',g);toast('You joined the group')}catch(e){oops(e,"Couldn't join that group")}}
    await loadGroups();
  }catch(e){oops(e,"Couldn't load your account")}
  const saved=store.get('ktb-group');
  await selectGroup(G.find(g=>g.id===saved)?saved:G[0]?.id||null);
  if(!P.name&&view!=='me'){show('me');setTimeout(()=>{toast('Add your name so the crew knows who you are');openM()},400)}
}

// ---------- auth ----------
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
function showAuth(){
  $('#app').hidden=true;$('#tabs').hidden=true;$('#fab').hidden=true;$('#auth').hidden=false;
  const code=store.get('ktb-join');if(code){$('#fa').code.value=code;$('#au-sub').textContent="You've been invited to join a crew."}
  $('#au-tip').hidden=standalone||!/iPhone|iPad|Android/i.test(navigator.userAgent);
}
$('#fa').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target,msg=$('#au-msg'),name=f.name.value.trim(),code=f.code.value.trim().toUpperCase();
  if(!name)return f.name.focus();
  $('#au-go').disabled=true;msg.textContent='Setting you up…';
  store.set('ktb-name',name);if(code)store.set('ktb-join',code);
  try{const {error}=await sb.auth.signInAnonymously();if(error)throw error}
  catch(err){msg.textContent=/anonymous/i.test(err.message||'')?'Sign-ups are switched off right now. Ask Tate.':(err.message||'That did not work. Try again.');$('#au-go').disabled=false}
});

// ---------- workout sheet ----------
$('#fw').type.innerHTML=TYPES.map(t=>`<option>${t}</option>`).join('');
$('#fw').intensity.innerHTML=INTS.map(t=>`<option>${t}</option>`).join('');
let pickM=new Set(),pickD=new Set();
const drawPicks=()=>$('#pm').innerHTML=MUSCLES.map(m=>`<button type="button" class="chip" data-pm="${m}" aria-pressed="${pickM.has(m)}">${m}</button>`).join('');
const drawDays=()=>$('#pd').innerHTML=DAYS.map(m=>`<button type="button" class="chip" data-pd="${m}" aria-pressed="${pickD.has(m)}">${m}</button>`).join('');
$('#pm').addEventListener('click',e=>{const b=e.target.closest('[data-pm]');if(!b)return;const m=b.dataset.pm;pickM.has(m)?pickM.delete(m):pickM.add(m);drawPicks()});
$('#pd').addEventListener('click',e=>{const b=e.target.closest('[data-pd]');if(!b)return;const m=b.dataset.pd;pickD.has(m)?pickD.delete(m):pickD.add(m);drawDays()});
$('#fw').type.addEventListener('change',e=>{const d=DEF_DAYS[e.target.value],cur=DAYS.filter(y=>pickD.has(y)).join();if(d&&(!pickD.size||Object.values(DEF_DAYS).some(x=>x.join()===cur))){pickD=new Set(d);drawDays()}});
function openW(w,attach){editW=w||null;attachTo=attach||null;const f=$('#fw');f.reset();$('#dw-h').textContent=w?'Edit workout':'New workout';
  f.title.value=w?.title||'';f.type.value=w?.type||'Full body lift';f.intensity.value=w?.intensity||'Moderate';f.exercises.value=w?.exercises||'';f.notes.value=w?.notes||'';
  pickM=new Set(w?.muscles||[]);drawPicks();pickD=new Set(w?w.days||[]:DEF_DAYS['Full body lift']);drawDays();
  $('#dw-del').hidden=!w;arm($('#dw-del'),false);$('#dw').showModal()}
$('#fw').addEventListener('submit',async e=>{
  if(e.submitter?.value!=='save')return;e.preventDefault();const f=e.target;
  const ex=f.exercises.value.trim();if(!ex)return toast('Paste the workout first');
  const row={group_id:gid,title:f.title.value.trim()||parse(ex).title||parse(ex).intro||parse(ex).blocks[0]?.hd||'Untitled workout',type:f.type.value,intensity:f.intensity.value,muscles:[...pickM],days:DAYS.filter(d=>pickD.has(d)),exercises:ex,notes:f.notes.value.trim(),updated_at:new Date().toISOString()};
  try{const q=editW?sb.from('workouts').update(row).eq('id',editW.id):sb.from('workouts').insert(row);
    const {data,error}=await q.select().single();if(error)throw error;
    W=[...W.filter(w=>w.id!==data.id),data];renderAll();$('#dw').close();toast('Workout saved');
    if(!editW&&attachTo){const {data:sd,error:se}=await sb.from('sessions').update({workout_id:data.id,updated_at:new Date().toISOString()}).eq('id',attachTo).select().single();if(se)throw se;S=[...S.filter(x=>x.id!==sd.id),{...sd,time:String(sd.time).slice(0,5)}];attachTo=null;renderAll();toast('Workout posted')}
    else if(!editW)setTimeout(()=>openS(null,data.id),250)}catch(err){oops(err)}
});

// ---------- lift sheet + locations ----------
function drawLocs(){
  const names=L.map(l=>l.name);if(selLoc&&!names.includes(selLoc))names.unshift(selLoc);
  $('#lp').innerHTML=names.map(n=>{const l=L.find(x=>x.name===n);return `<button type="button" class="chip" data-loc="${esc(n)}" aria-pressed="${n===selLoc}">${esc(n)}${l?`<span class="rm" data-rmloc="${esc(l.id)}" aria-label="Remove">✕</span>`:''}</button>`}).join('')+`<button type="button" class="chip" id="addloc">+ New</button>`;
}
function syncEW(){const v=$('#fs').workout.value;const b=$('#ds-ew');b.hidden=!v;b.dataset.ew=v}
function fillWorkouts(){const f=$('#fs'),cur=f.workout.value,dy=f.date.value?dayOf(f.date.value):null;
  const all=[...W].sort((a,b)=>created(b)-created(a)),fit=all.filter(w=>(w.days||[]).includes(dy)),rest=all.filter(w=>!fit.includes(w));
  const o=w=>`<option value="${esc(w.id)}">${esc(w.title)}${w.type?' · '+esc(w.type):''}</option>`;
  f.workout.innerHTML='<option value="">Workout TBA</option>'+(fit.length?`<optgroup label="${esc(FULL[dy])} workouts">${fit.map(o).join('')}</optgroup><optgroup label="Other workouts">${rest.map(o).join('')}</optgroup>`:all.map(o).join(''));
  if(cur)f.workout.value=cur}
function drawQD(){const f=$('#fs'),cur=f.date.value;const out=[];for(let i=0;i<7;i++){const d=new Date();d.setDate(d.getDate()+i);const k=ymd(d);out.push(`<button type="button" class="chip" data-qd="${k}" aria-pressed="${k===cur}">${i===0?'Today':i===1?'Tomorrow':DAYS[(d.getDay()+6)%7]+' '+d.getDate()}</button>`)}$('#qd').innerHTML=out.join('')}
$('#qd').addEventListener('click',e=>{const b=e.target.closest('[data-qd]');if(!b)return;tap();$('#fs').date.value=b.dataset.qd;fillWorkouts();drawQD()});
$('#fs').date.addEventListener('change',()=>{fillWorkouts();drawQD();syncEW()});
$('#fs').workout.addEventListener('change',syncEW);
function openS(s,wid,day){editS=s||null;const f=$('#fs');f.reset();$('#ds-h').textContent=s?'Edit lift':'Set the lift';
  const last=[...S].sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at)))[0];
  let date=s?.date||day||today();const ww=!s&&wid&&wById(wid);
  if(!day&&ww&&(ww.days||[]).length){for(let i=0;i<7;i++){const d=new Date();d.setDate(d.getDate()+i);if(ww.days.includes(dayOf(ymd(d)))){date=ymd(d);break}}}
  f.date.value=date;fillWorkouts();drawQD();
  f.time.value=s?.time||last?.time||'17:30';f.workout.value=s?.workout_id||wid||'';f.note.value=s?.note||'';syncEW();
  selLoc=s?.location||last?.location||L[0]?.name||null;$('#nl').hidden=true;$('#lp').classList.remove('managing');$('#mng').textContent='Edit';drawLocs();
  $('#ds-del').hidden=!s;arm($('#ds-del'),false);$('#ds').showModal()}
$('#lp').addEventListener('click',async e=>{
  const rm=e.target.closest('[data-rmloc]');
  if(rm&&$('#lp').classList.contains('managing')){e.preventDefault();const {error}=await sb.from('locations').delete().eq('id',rm.dataset.rmloc);if(error)return oops(error);L=L.filter(l=>l.id!==rm.dataset.rmloc);drawLocs();toast('Location removed');return}
  if(e.target.closest('#addloc')){$('#nl').hidden=false;$('#nl-name').focus();return}
  const b=e.target.closest('[data-loc]');if(b){tap();selLoc=b.dataset.loc;drawLocs()}
});
$('#mng').addEventListener('click',()=>{const on=$('#lp').classList.toggle('managing');$('#mng').textContent=on?'Done':'Edit'});
$('#nl-x').addEventListener('click',()=>{$('#nl').hidden=true;$('#nl-name').value='';$('#nl-addr').value=''});
$('#nl-add').addEventListener('click',async()=>{
  const name=$('#nl-name').value.trim(),address=$('#nl-addr').value.trim();if(!name)return $('#nl-name').focus();
  const ex=L.find(l=>l.name.toLowerCase()===name.toLowerCase());
  if(!ex){const {data,error}=await sb.from('locations').insert({group_id:gid,name,address}).select().single();if(error)return oops(error);L=[...L,data]}
  selLoc=ex?ex.name:name;$('#nl').hidden=true;$('#nl-name').value='';$('#nl-addr').value='';drawLocs();toast('Location added');
});
$('#fs').addEventListener('submit',async e=>{
  if(e.submitter?.value!=='save')return;e.preventDefault();const f=e.target;
  if(!selLoc)return toast('Pick a location');
  const row={group_id:gid,date:f.date.value,time:f.time.value,location:selLoc,address:(L.find(l=>l.name===selLoc)||{}).address||'',workout_id:f.workout.value||null,note:f.note.value.trim(),updated_at:new Date().toISOString()};
  if(!row.date||!row.time)return;
  try{const q=editS?sb.from('sessions').update(row).eq('id',editS.id):sb.from('sessions').insert(row);
    const {data,error}=await q.select().single();if(error)throw error;
    S=[...S.filter(s=>s.id!==data.id),{...data,time:String(data.time).slice(0,5)}];hd=data.date;renderAll();$('#ds').close();toast('Lift saved');show('home')}catch(err){oops(err)}
});

function arm(b,on){b.dataset.armed=on?'1':'';b.textContent=on?'Tap again to delete':'Delete'}
$('#dw-del').addEventListener('click',async e=>{const b=e.currentTarget;if(!b.dataset.armed)return arm(b,true);const {error}=await sb.from('workouts').delete().eq('id',editW.id);if(error)return oops(error);W=W.filter(w=>w.id!==editW.id);renderAll();$('#dw').close();toast('Workout deleted')});
$('#ds-del').addEventListener('click',async e=>{const b=e.currentTarget;if(!b.dataset.armed)return arm(b,true);const {error}=await sb.from('sessions').delete().eq('id',editS.id);if(error)return oops(error);S=S.filter(s=>s.id!==editS.id);renderAll();$('#ds').close();toast('Lift deleted')});

// ---------- profile ----------
function openM(){const f=$('#fm');f.name.value=P.name||'';f.bw.value=P.bw||'';f.height.value=P.height||'';$('#dm').showModal()}
async function saveMe(patch){const {data,error}=await sb.from('profiles').update({...patch,updated_at:new Date().toISOString()}).eq('id',me.id).select().single();if(error){oops(error);return false}P=data;const m=M.find(x=>x.user_id===me.id);if(m)m.profile=data;renderMe();return true}
$('#fm').addEventListener('submit',async e=>{
  if(e.submitter?.value!=='save')return;e.preventDefault();const f=e.target;
  if(await saveMe({name:f.name.value.trim(),bw:f.bw.value.trim(),height:f.height.value.trim()})){$('#dm').close();toast('Profile saved')}
});
document.addEventListener('change',async e=>{const k=e.target.dataset?.pf;if(!k)return;const v=e.target.value.trim();if(v===(P[k]||''))return;setTimeout(async()=>{const f=document.activeElement?.dataset?.pf;if(await saveMe({[k]:v})){toast('Saved');if(f){const n=document.querySelector(`[data-pf="${f}"]`);n?.focus({preventScroll:true})}}},0)});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.dataset?.pf){e.preventDefault();e.target.blur()}});
// tap outside closes open dropdowns
document.addEventListener('click',e=>{
  if(locOpen&&!e.target.closest('.fpanel,[data-act=locsel]')){locOpen=false;renderHome()}
  if(openF&&!e.target.closest('#fp,#fpan')){openF=null;chips()}
},true);
$('#photo').addEventListener('change',async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try{const bmp=await createImageBitmap(file);const s=Math.min(bmp.width,bmp.height),c=document.createElement('canvas');c.width=c.height=320;
    c.getContext('2d').drawImage(bmp,(bmp.width-s)/2,(bmp.height-s)/2,s,s,0,0,320,320);
    if(await saveMe({photo:c.toDataURL('image/jpeg',.82)}))toast('Photo saved')}catch(err){toast("Couldn't read that photo")}
});

// ---------- groups ----------
const inviteLink=()=>location.origin+'/?join='+encodeURIComponent(group()?.invite_code||'');
$('#fg').addEventListener('submit',async e=>{
  if(e.submitter?.value!=='save')return;e.preventDefault();const name=e.target.name.value.trim();if(!name)return;
  const {data,error}=await sb.rpc('create_group',{group_name:name});if(error)return oops(error);
  await loadGroups();$('#dg').close();await selectGroup(data);toast('Group created. Invite your crew!');
});
$('#fj').addEventListener('submit',async e=>{
  if(e.submitter?.value!=='save')return;e.preventDefault();const code=e.target.code.value.trim();if(!code)return;
  const {data,error}=await sb.rpc('join_group',{code});if(error)return oops(error);
  await loadGroups();$('#dj').close();await selectGroup(data);toast('You joined '+(group()?.name||'the group'));
});
async function invite(){
  const g=group();if(!g)return;const url=inviteLink();
  try{if(navigator.share){await navigator.share({title:'Join '+g.name+' on KTB Lift',text:`Join ${g.name} on KTB Lift. Invite code: ${g.invite_code}`,url});return}}catch(e){if(e.name==='AbortError')return}
  copyLink();
}
async function copyLink(){try{await navigator.clipboard.writeText(inviteLink());toast('Invite link copied')}catch(e){toast('Code: '+(group()?.invite_code||''))}}

// ---------- clicks ----------
for(const d of document.querySelectorAll('dialog'))d.addEventListener('click',e=>{if(e.target===d)d.close()});
document.addEventListener('click',async e=>{
  const t=e.target.closest('button');if(!t)return;const d=t.dataset;
  if(t.id==='ava')return $('#photo').click();
  if(d.act){const a=d.act;
    if(a==='editme')return openM();
    if(a==='addworkout')return openW(null,d.attach);
    if(a==='reset'){tap();resetArm=true;renderHome();return document.querySelector('.rconf')?.scrollIntoView({behavior:'smooth',block:'center'})}
    if(a==='resetno'){resetArm=false;return renderHome()}
    if(a==='resetyes'){resetArm=false;const ids=S.filter(x=>x.date===hd).map(x=>x.id);
      if(ids.length){const {error}=await sb.from('sessions').delete().in('id',ids);if(error)return oops(error)}
      S=S.filter(x=>!ids.includes(x.id));tbaOpen=false;tbaPick=false;tbaText='';locOpen=false;renderAll();$('#app').scrollTo({top:0,behavior:'smooth'});return toast('Day reset')}
    if(a==='savelift'){tap();const txt=$('#tba-t')?.value.trim();if(tbaOpen&&txt)return quickPost(txt);
      try{await ensureS({});tbaOpen=false;tbaPick=false;renderAll();const d=pdate(hd).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});toast('Lift saved for '+d)}catch(err){oops(err)}return}
    if(a==='dprev')return goDay(shift(hd,-1),-1);
    if(a==='dnext')return goDay(shift(hd,1),1);
    if(a==='dtoday')return goDay(today(),today()<hd?-1:1);
    if(a==='tba'){tbaOpen=true;renderHome();return setTimeout(()=>$('#tba-t')?.focus({preventScroll:true}),50)}
    if(a==='tbacancel'){tbaOpen=false;tbaPick=false;tbaQ='';tbaText='';return renderHome()}
    if(a==='tbapick'){tap();tbaPick=!tbaPick;return renderHome()}
    if(a==='tbarand'){const cur=dayS()?.workout_id,fit=dayFit();let pool=W.filter(w=>fit(w)&&w.id!==cur);if(!pool.length)pool=W.filter(w=>w.id!==cur);if(!pool.length)pool=W;
      const r=pool[Math.floor(Math.random()*pool.length)];tap();return attachW(r.id,'Random: '+r.title)}
    if(a==='tbapost')return quickPost($('#tba-t')?.value);
    if(a==='paste'){let txt='';try{txt=await navigator.clipboard.readText()}catch(e){}
      if(!txt.trim()){$('#tba-t')?.focus();return toast('Long-press the box and tap Paste')}
      $('#tba-t').value=txt;return quickPost(txt)}
    if(a==='locsel'){tap();locOpen=!locOpen;return renderHome()}
    if(a==='newloc'){locOpen=false;const n=dayS();if(n)openS(n);else openS(null,null,hd);$('#nl').hidden=false;setTimeout(()=>$('#nl-name').focus(),300);return renderHome()}
    if(a==='newgroup'){$('#fg').reset();return $('#dg').showModal()}
    if(a==='joingroup'){$('#fj').reset();return $('#dj').showModal()}
    if(a==='invite')return invite();
    if(a==='copycode')return copyLink();
    if(a==='newcode'){const {error}=await sb.rpc('reset_invite',{g:gid});if(error)return oops(error);await loadGroups();renderMe();return toast('New code made. Old links no longer work')}
    if(a==='leave'){if(armed!=='leave'){armed='leave';return renderMe()}armed=null;
      const leaders=M.filter(m=>m.role==='leader');if(group()?.role==='leader'&&leaders.length===1&&M.length>1)return toast('Make someone else a leader first'),renderMe();
      const {error}=await sb.from('group_members').delete().eq('group_id',gid).eq('user_id',me.id);if(error)return oops(error);
      await loadGroups();await selectGroup(G[0]?.id||null);return toast('You left the group')}
    return;
  }
  if(d.pickw){tap();const w=wById(d.pickw);return attachW(d.pickw,'Set to '+(w?.title||'workout'))}
  if(d.hloc!==undefined){tap();locOpen=false;
    if(!canWrite)return renderHome();
    try{await ensureS({location:d.hloc,address:(L.find(l=>l.name===d.hloc)||{}).address||''})}catch(err){return oops(err)}
    renderAll();return toast('Location set to '+d.hloc)}
  if(d.gsel){tap();armed=null;loaded=false;renderMe();await selectGroup(d.gsel);return}
  if(d.role){const m=M.find(x=>x.user_id===d.role);const {error}=await sb.from('group_members').update({role:m.role==='leader'?'member':'leader'}).eq('group_id',gid).eq('user_id',d.role);if(error)return oops(error);await loadMembers();renderMe();return}
  if(d.kick){if(armed!==d.kick){armed=d.kick;return renderMe()}armed=null;const {error}=await sb.from('group_members').delete().eq('group_id',gid).eq('user_id',d.kick);if(error)return oops(error);await loadMembers();renderMe();return toast('Removed from the group')}
  if(d.fo){tap();openF=openF===d.fo?null:d.fo;chips();return}
  if(d.fd!==undefined){tap();filt.day=filt.day===d.fd?null:d.fd;openF=null;renderWorkouts()}
  else if(d.ft!==undefined){tap();filt.type=filt.type===d.ft?null:d.ft;openF=null;renderWorkouts()}
  else if(d.fm!==undefined){tap();filt.muscle.has(d.fm)?filt.muscle.delete(d.fm):filt.muscle.add(d.fm);renderWorkouts()}
  else if(d.fi!==undefined){tap();filt.int=filt.int===d.fi?null:d.fi;openF=null;renderWorkouts()}
  else if(d.clear!==undefined){openF=null;filt.day=null;filt.type=null;filt.int=null;filt.muscle.clear();filt.q='';$('#q').value='';renderWorkouts()}
  else if(d.ew){e.preventDefault();if(t.id==='ds-ew')$('#ds').close();openW(wById(d.ew))}
  else if(d.es){openS(S.find(s=>s.id===d.es))}
  else if(d.ns!==undefined){e.preventDefault();d.ns?openS(null,d.ns):openS(null,null,hd)}
  else if(d.copy){const s=S.find(x=>x.id===d.copy);try{await navigator.clipboard.writeText(groupText(s));toast('Copied for the group chat')}catch(err){toast('Copy was blocked on this device')}}
});
$('#fab').addEventListener('click',()=>{tap();if(!gid){toast('First, create your group');$('#fg').reset();return $('#dg').showModal()}const n=dayS();if(view==='home'&&!(n&&n.workout_id)&&canWrite){tbaOpen=true;renderHome();$('#app').scrollTo(0,0);return setTimeout(()=>$('#tba-t')?.focus({preventScroll:true}),50)}openW(null)});
{let sx=0,sy=0,ok=false;
  document.addEventListener('touchstart',e=>{const t=e.touches[0];ok=view==='home'&&e.touches.length===1&&!e.target.closest('textarea,input,select,.fpanel,dialog,.tabs,#auth');sx=t.clientX;sy=t.clientY},{passive:true});
  document.addEventListener('touchend',e=>{if(!ok||!gid||view!=='home'||document.querySelector('dialog[open]'))return;const t=e.changedTouches[0],dx=t.clientX-sx,dy=t.clientY-sy;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5)goDay(shift(hd,dx<0?1:-1),dx<0?1:-1)},{passive:true})}
document.addEventListener('input',e=>{if(e.target.classList.contains('pin'))e.target.style.width=Math.max((e.target.value||e.target.placeholder).length,2)+.4+'ch';if(e.target.id==='tba-t')tbaText=e.target.value;
  if(e.target.id==='tba-q'){tbaQ=e.target.value;const pos=e.target.selectionStart;renderHome();const q=$('#tba-q');q.focus({preventScroll:true});q.setSelectionRange(pos,pos)}});
$('#q').addEventListener('input',e=>{filt.q=e.target.value;renderWorkouts()});
document.addEventListener('visibilitychange',async()=>{if(document.visibilityState==='visible'&&gid&&me){try{await Promise.all([loaders.workouts(),loaders.sessions(),loaders.locations()]);renderAll()}catch(e){}}});

// ---------- start ----------
const params=new URLSearchParams(location.search);
if(params.get('join')){store.set('ktb-join',params.get('join').toUpperCase());history.replaceState(null,'','/')}
const cfg=window.KTB_CONFIG||{};
if(!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY||!window.supabase){$('#setup').hidden=false}
else{
  sb=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
  let booted=false;
  sb.auth.onAuthStateChange((ev,session)=>{
    if(session?.user&&!booted){booted=true;me=session.user;setTimeout(boot,0)}
    else if(!session&&ev!=='INITIAL_SESSION_PENDING'){if(booted)location.reload();else showAuth()}
  });
}
if('serviceWorker' in navigator&&location.protocol==='https:'){
  navigator.serviceWorker.register('/sw.js').then(reg=>{document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')reg.update().catch(()=>{})})}).catch(()=>{});
  let had=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had)location.reload();had=true});
}
}

// iOS can leave the page shifted after the keyboard closes, which floats the tab bar mid-screen. Snap it back.
document.addEventListener('focusout',()=>setTimeout(()=>{if(!document.activeElement?.matches?.('input,textarea,select')&&(window.scrollY||document.documentElement.scrollTop))window.scrollTo(0,0)},60));
window.visualViewport?.addEventListener('resize',()=>{if(window.visualViewport.height>=window.innerHeight-1&&window.scrollY)window.scrollTo(0,0)});
