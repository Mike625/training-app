'use strict';
const KEY='training-v1';
let S=JSON.parse(localStorage.getItem(KEY)||'null')||{programm:null,einstellungen:{},verlauf:[],opt:{},pause:75,entwurf:null};
const save=()=>localStorage.setItem(KEY,JSON.stringify(S));
const app=document.getElementById('app');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{const n=parseFloat(String(v).replace(',','.'));return Number.isFinite(n)?n:null};
const fmt=n=>String(Math.round(n*10)/10).replace('.',',');
const day=d=>d?d.split('-').reverse().join('.'):'ohne Datum';
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};

function parse(line){
  const m=line.match(/^(.*)\s+(\d+)x(\d+)-(\d+)(s?)$/);
  return m?{name:m[1],saetze:+m[2],min:+m[3],max:+m[4],zeit:m[5]==='s',schema:m[2]+'x'+m[3]+'-'+m[4]+m[5]}
          :{name:line,saetze:3,min:8,max:12,zeit:false,schema:'3x8-12'};
}
// Einträge je Übung, chronologisch; Einträge ohne Datum zuerst
function history(name){
  return S.verlauf.filter(e=>name in e.gewichte_kg||e.saetze?.[name])
    .map(e=>({datum:e.datum,einheit:e.einheit,kg:e.gewichte_kg[name]??null,saetze:e.saetze?.[name]||null}))
    .sort((a,b)=>(a.datum||'').localeCompare(b.datum||''));
}
// Schrittweite: Median der bisherigen Erhöhungen, sonst 2,5 kg
function step(name){
  if(S.opt[name]?.schritt) return S.opt[name].schritt;
  const w=history(name).map(h=>h.kg).filter(x=>x!==null);
  const d=w.slice(1).map((x,i)=>x-w[i]).filter(x=>x>0).sort((a,b)=>a-b);
  return d.length?Math.round(d[Math.floor((d.length-1)/2)]*10)/10:2.5;
}
// Doppelte Progression: alle Sätze an der Obergrenze -> Gewicht erhöhen
function advice(ex,einheit){
  const h=history(ex.name);
  if(!h.length) return {kg:null,text:''};
  const last=h[h.length-1];
  const logged=h.filter(x=>x.saetze&&x.einheit===einheit).pop();
  const gap=last.datum?Math.round((Date.parse(today())-Date.parse(last.datum))/864e5):0;
  if(gap>28) return {kg:last.kg,text:`${gap} Tage seit dem letzten Eintrag: vorsichtig einsteigen, 1-3 Wiederholungen Reserve.`};
  if(!logged) return {kg:last.kg,text:''};
  const full=logged.saetze.length>=ex.saetze&&logged.saetze.every(s=>s.wdh>=ex.max);
  if(!full) return {kg:logged.kg,text:`Ziel: Wiederholungen steigern (bis ${ex.max}${ex.zeit?' s':''}).`};
  if(ex.zeit||!logged.kg) return {kg:logged.kg,text:'Obergrenze erreicht: schwerere Variante oder Zusatzgewicht wählen.'};
  const kg=Math.round((logged.kg+step(ex.name))*10)/10;
  return {kg,text:`Steigern: ${fmt(kg)} kg (alle Sätze mit ${ex.max} geschafft).`};
}

function start(){
  app.innerHTML='<h1>Training</h1>';
  if(!S.programm){
    app.innerHTML+='<div class="card">Noch keine Daten. Importiere deine Datei <b>trainingsdaten.json</b>. Sie bleibt nur auf diesem Gerät.</div>';
  }else{
    if(S.entwurf) app.innerHTML+=`<button class="big done" data-act="weiter">Einheit ${esc(S.entwurf.einheit)} fortsetzen</button>`;
    const last=S.verlauf.filter(e=>e.einheit).map(e=>e).pop();
    if(last) app.innerHTML+=`<p class="mut">Zuletzt: Einheit ${esc(last.einheit)} am ${day(last.datum)}</p>`;
    for(const k of Object.keys(S.programm)) app.innerHTML+=`<button class="big" data-act="start" data-k="${esc(k)}">Einheit ${esc(k)} starten</button>`;
    app.innerHTML+='<button class="big sec" data-act="liste">Verlauf je Übung</button>';
    app.innerHTML+=`<div class="card">Pause <select id="pause">${[60,75,90].map(s=>`<option value="${s}" ${s===S.pause?'selected':''}>${s} s</option>`).join('')}</select></div>`;
    app.innerHTML+='<button class="sec big" data-act="export">Sicherung speichern</button>';
  }
  app.innerHTML+='<label class="btn sec big">Daten importieren<input type="file" id="file" accept=".json,application/json" hidden></label>';
}

function training(){
  const d=S.entwurf;
  app.innerHTML=`<button class="sec" data-act="home">‹ Zurück</button><h1>Einheit ${esc(d.einheit)}</h1>`;
  S.programm[d.einheit].forEach((line,i)=>{
    const ex=parse(line),a=advice(ex,d.einheit),h=history(ex.name),last=h[h.length-1];
    const u=d.u[ex.name]??={kg:a.kg,saetze:Array.from({length:ex.saetze},()=>({kg:'',wdh:'',ok:false}))};
    const side=S.opt[ex.name]?.seite;
    let info=last?`Zuletzt ${last.kg===null?'–':fmt(last.kg)+' kg'}${last.saetze?' ('+last.saetze.map(s=>s.wdh).join('/')+')':''}, ${day(last.datum)}`:'Noch kein Eintrag';
    let html=`<div class="card"><h2>${esc(ex.name)} <span class="mut">${esc(ex.schema)}${side?' · pro Seite':''}</span></h2><div class="mut">${info}</div>`;
    if(S.einstellungen[ex.name]) html+=`<div class="mut">Einstellung: ${esc(S.einstellungen[ex.name])}</div>`;
    if(a.text) html+=`<div class="tip">${esc(a.text)}</div>`;
    u.saetze.forEach((s,j)=>{
      html+=`<div class="row"><span class="mut">${j+1}</span>
<input inputmode="decimal" aria-label="kg, Satz ${j+1}" data-f="kg" data-n="${esc(ex.name)}" data-j="${j}" value="${esc(s.kg)}" placeholder="${u.kg===null?'kg':fmt(u.kg)+' kg'}">
<input inputmode="numeric" aria-label="${ex.zeit?'Sekunden':'Wiederholungen'}, Satz ${j+1}" data-f="wdh" data-n="${esc(ex.name)}" data-j="${j}" value="${esc(s.wdh)}" placeholder="${ex.zeit?'Sek.':'Wdh.'}">
<button class="${s.ok?'done':'sec'}" data-act="ok" data-n="${esc(ex.name)}" data-j="${j}" aria-label="Satz ${j+1} fertig">✓</button></div>`;
    });
    app.innerHTML+=html+'</div>';
  });
  app.innerHTML+='<button class="big done" data-act="ende">Einheit speichern</button><button class="big sec" data-act="abbruch">Verwerfen</button>';
}

function finish(){
  const d=S.entwurf,e={datum:d.datum,einheit:d.einheit,gewichte_kg:{},saetze:{}};
  for(const [n,u] of Object.entries(d.u)){
    const done=u.saetze.filter(s=>s.ok);
    if(!done.length) continue;
    e.saetze[n]=done.map(s=>({kg:num(s.kg)??0,wdh:num(s.wdh)}));
    e.gewichte_kg[n]=Math.max(...e.saetze[n].map(s=>s.kg));
  }
  if(!Object.keys(e.saetze).length) return alert('Noch kein Satz abgehakt.');
  S.verlauf.push(e);S.entwurf=null;save();stopTimer();start();scrollTo(0,0);
}

function list(){
  const names=[...new Set(S.verlauf.flatMap(e=>Object.keys(e.gewichte_kg)))].sort((a,b)=>a.localeCompare(b,'de'));
  app.innerHTML='<button class="sec" data-act="home">‹ Zurück</button><h1>Verlauf</h1>'+names.map(n=>`<button class="big sec" data-act="detail" data-n="${esc(n)}">${esc(n)}</button>`).join('');
}
function chart(pts){
  if(pts.length<2) return '<p class="mut">Für ein Diagramm sind mindestens zwei datierte Einträge nötig.</p>';
  const t=pts.map(p=>Date.parse(p.datum)),w=pts.map(p=>p.kg);
  const t0=t[0],t1=t[t.length-1]||t0+1,lo=Math.min(...w),hi=Math.max(...w),r=hi-lo||1;
  const X=v=>40+(v-t0)/(t1-t0||1)*270,Y=v=>140-(v-lo)/r*120;
  return `<svg viewBox="0 0 320 165" role="img" aria-label="Gewicht in kg über die Zeit">
<g font-size="10" fill="currentColor"><text x="0" y="24">${fmt(hi)}</text><text x="0" y="143">${fmt(lo)}</text><text x="40" y="160">${day(pts[0].datum)}</text><text x="310" y="160" text-anchor="end">${day(pts[pts.length-1].datum)}</text></g>
<polyline fill="none" stroke="var(--acc)" stroke-width="2" points="${pts.map((p,i)=>X(t[i])+','+Y(p.kg)).join(' ')}"/>
${pts.map((p,i)=>`<circle cx="${X(t[i])}" cy="${Y(p.kg)}" r="3" fill="var(--acc)"><title>${day(p.datum)}: ${fmt(p.kg)} kg</title></circle>`).join('')}</svg>`;
}
function detail(n){
  const h=history(n),o=S.opt[n]||{};
  app.innerHTML=`<button class="sec" data-act="liste">‹ Zurück</button><h1>${esc(n)}</h1>
<div class="card">${chart(h.filter(x=>x.datum&&x.kg!==null))}</div>
<div class="card"><label>Schrittweite (kg)<input inputmode="decimal" data-opt="schritt" data-n="${esc(n)}" value="${fmt(step(n))}"></label>
<label><input type="checkbox" style="width:auto" data-opt="seite" data-n="${esc(n)}" ${o.seite?'checked':''}> Gewicht gilt pro Seite</label></div>
<div class="card"><table>${h.slice().reverse().map(x=>`<tr><td>${day(x.datum)}</td><td>${x.kg===null?'–':fmt(x.kg)+' kg'}</td><td class="mut">${x.saetze?x.saetze.map(s=>fmt(s.kg)+'×'+(s.wdh??'–')).join(', '):''}</td></tr>`).join('')}</table></div>`;
}

let end=0,tick=null;
function startTimer(){end=Date.now()+S.pause*1000;document.getElementById('timer').hidden=false;clearInterval(tick);tick=setInterval(draw,250);draw()}
function draw(){
  const s=Math.max(0,Math.ceil((end-Date.now())/1000));
  document.getElementById('tval').textContent=s?`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`:'Los!';
  if(!s){clearInterval(tick);navigator.vibrate?.(300)}
}
function stopTimer(){clearInterval(tick);document.getElementById('timer').hidden=true}
document.getElementById('tstop').onclick=stopTimer;
document.getElementById('tplus').onclick=()=>{end=Math.max(end,Date.now())+15000;clearInterval(tick);tick=setInterval(draw,250);draw()};

function valid(j){return j&&j.programm&&Object.values(j.programm).every(a=>Array.isArray(a)&&a.every(x=>typeof x==='string'))&&Array.isArray(j.verlauf)&&j.verlauf.every(e=>e&&typeof e.gewichte_kg==='object')}

app.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-act]');if(!b) return;
  const {act,k,n,j}=b.dataset;
  if(act==='home') start();
  else if(act==='weiter') training();
  else if(act==='start'){
    if(S.entwurf&&!confirm('Offene Einheit verwerfen?')) return;
    S.entwurf={einheit:k,datum:today(),u:{}};save();training();scrollTo(0,0);
  }else if(act==='ok'){
    const u=S.entwurf.u[n],s=u.saetze[j];
    if(!s.ok){
      if(s.kg==='') s.kg=u.kg===null?'0':fmt(u.kg);
      if(num(s.wdh)===null) return alert('Bitte zuerst die Wiederholungen eintragen.');
    }
    s.ok=!s.ok;save();
    b.className=s.ok?'done':'sec';
    b.parentElement.querySelector('[data-f=kg]').value=s.kg;
    if(s.ok) startTimer();
  }else if(act==='ende') finish();
  else if(act==='abbruch'){if(confirm('Eingaben dieser Einheit verwerfen?')){S.entwurf=null;save();stopTimer();start()}}
  else if(act==='liste'){list();scrollTo(0,0)}
  else if(act==='detail'){detail(n);scrollTo(0,0)}
  else if(act==='export'){
    const {programm,einstellungen,verlauf,opt,pause}=S;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify({programm,einstellungen,verlauf,opt,pause},null,1)],{type:'application/json'}));
    a.download=`training-sicherung-${today()}.json`;a.click();
  }
});
app.addEventListener('input',ev=>{
  const t=ev.target;
  if(t.dataset.f){S.entwurf.u[t.dataset.n].saetze[t.dataset.j][t.dataset.f]=t.value;save()}
});
app.addEventListener('change',async ev=>{
  const t=ev.target;
  if(t.id==='pause'){S.pause=+t.value;save()}
  else if(t.dataset.opt){
    const o=S.opt[t.dataset.n]??={};
    o[t.dataset.opt]=t.type==='checkbox'?t.checked:num(t.value);save();
  }else if(t.id==='file'&&t.files[0]){
    let j;try{j=JSON.parse(await t.files[0].text())}catch{}
    if(!valid(j)) return alert('Diese Datei hat nicht das erwartete Format.');
    if(S.verlauf.length&&!confirm('Vorhandene Daten durch den Import ersetzen?')) return;
    S={programm:j.programm,einstellungen:j.einstellungen||{},verlauf:j.verlauf,opt:j.opt||{},pause:j.pause||75,entwurf:null};
    save();start();
  }
});
navigator.storage?.persist?.();
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
start();
