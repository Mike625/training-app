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

// Übungsvorschläge nach Muskelgruppe
const UEBUNGEN={
'Brust':['Brustpresse','Vertical Chest Press','Bankdrücken Langhantel','Bankdrücken Kurzhantel','Schrägbankdrücken Langhantel','Schrägbankdrücken Kurzhantel','Schrägbankdrücken Maschine','Negativ-Bankdrücken','Pec Fly','Fliegende Kurzhantel','Cable Crossover','Liegestütze','Dips (Brust)','Multipresse Bankdrücken'],
'Rücken':['Latzug','Latzug eng','Latzug Untergriff','Klimmzüge','Klimmzugmaschine (unterstützt)','Rudern sitzend','Rudern Kabel','Rudern Langhantel','Rudern Kurzhantel einarmig','T-Bar-Rudern','High Row','Low Row','Überzüge Kabel','Kreuzheben','Rückenstrecker','Hyperextensions'],
'Schultern':['Schulterpresse Maschine','Schulterdrücken Kurzhantel','Schulterdrücken Langhantel','Arnold Press','Seitheben Kurzhantel','Seitheben Kabel','Seitheben Maschine','Frontheben','Rear Delt','Reverse Flys Kurzhantel','Face Pull','Aufrechtes Rudern','Shrugs'],
'Bizeps':['Bizeps Seilzug','Bizepscurls Kurzhantel','Bizepscurls Langhantel','SZ-Curls','Hammercurls','Konzentrationscurls','Scottcurls','Schrägbankcurls','Bizepsmaschine'],
'Trizeps':['Trizeps Seilzug','Trizepsdrücken Stange','Trizeps Überkopf Seil','French Press','Kickbacks','Enges Bankdrücken','Dips (Trizeps)','Trizepsmaschine'],
'Beine vorne':['Beinpresse','Kniebeuge Langhantel','Frontkniebeuge','Goblet Squat','Multipresse Kniebeuge','Hackenschmidt','Beinstrecker','Ausfallschritte','Bulgarian Split Squat','Step-ups','Sissy Squat'],
'Beine hinten und Gesäß':['Beinbeuger','Beinbeuger liegend','Beinbeuger sitzend','Rumänisches Kreuzheben','Hip Thrust','Glute Bridge','Glute Kickback Kabel','Nordic Curls','Good Mornings','Kettlebell Swing','Abduktoren','Adduktoren'],
'Waden':['Waden','Wadenheben stehend','Wadenheben sitzend','Wadenheben Beinpresse'],
'Rumpf':['Plank','Seitstütz','Crunches','Kabel-Crunches','Bauchmaschine','Beinheben hängend','Beinheben liegend','Russian Twist','Pallof Press','Dead Bug','Bird Dog','Ab Wheel']
};
const GRUPPE=n=>Object.keys(UEBUNGEN).find(g=>UEBUNGEN[g].includes(n))||'Eigene';
const norm=t=>t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss');

function edit(k){
  seite('training');
  const l=S.programm[k];
  app.innerHTML=`<button class="zurueck" data-act="menu">‹ Menü</button><h1>Einheit ${esc(k)} anpassen</h1>`+l.map((line,i)=>{
    const e=parse(line),f=(key,label)=>`<label class="mut">${label}<input inputmode="numeric" data-ed="${key}" data-k="${esc(k)}" data-i="${i}" value="${e[key]}"></label>`;
    return `<div class="card"><h2>${esc(e.name)}</h2><div class="mut">${esc(GRUPPE(e.name))}</div><div class="drei">${f('saetze','Sätze')}${f('min',e.zeit?'Sek. von':'Wdh. von')}${f('max','bis')}</div>
<div class="knopf"><button class="sec" data-act="hoch" data-k="${esc(k)}" data-i="${i}" aria-label="nach oben">↑</button><button class="sec" data-act="runter" data-k="${esc(k)}" data-i="${i}" aria-label="nach unten">↓</button><button class="sec" data-act="tausch" data-k="${esc(k)}" data-i="${i}">Tauschen</button><button class="sec" data-act="weg" data-k="${esc(k)}" data-i="${i}">Entfernen</button></div></div>`;
  }).join('')+`<button class="big" data-act="neu" data-k="${esc(k)}">Übung hinzufügen</button>`+(Object.keys(S.programm).length>1?`<button class="big sec" data-act="einheitweg" data-k="${esc(k)}">Einheit ${esc(k)} löschen</button>`:'');
}
let ziel=null; // {k, i}: i = null bedeutet neue Übung
function picker(){
  seite('');
  app.innerHTML=`<button class="zurueck" data-act="edit" data-k="${esc(ziel.k)}">‹ Zurück</button><h1>Übung wählen</h1>
<input id="suche" type="search" placeholder="Suchen, z. B. Rudern oder Brust" autocomplete="off"><div id="treffer"></div>`;
  treffer('');
}
function treffer(q){
  const bekannt=Object.values(UEBUNGEN).flat();
  const eigene=[...new Set([...S.verlauf.flatMap(e=>Object.keys(e.gewichte_kg)),...Object.values(S.programm).flat().map(x=>parse(x).name)])].filter(n=>!bekannt.includes(n));
  const belegt=S.programm[ziel.k].map(x=>parse(x).name);
  let html='';
  for(const [g,namen] of Object.entries({...UEBUNGEN,Eigene:eigene})){
    const m=namen.filter(n=>!belegt.includes(n)&&norm(n+' '+g).includes(norm(q)));
    if(m.length) html+=`<h2>${esc(g)}</h2>`+m.map(n=>`<button class="big sec" data-act="nimm" data-n="${esc(n)}">${esc(n)}</button>`).join('');
  }
  const t=q.trim();
  if(t&&![...bekannt,...eigene,...belegt].some(n=>norm(n)===norm(t))) html+=`<button class="big" data-act="nimm" data-n="${esc(t)}">„${esc(t)}“ als eigene Übung anlegen</button>`;
  document.getElementById('treffer').innerHTML=html||'<p class="mut">Kein Treffer (oder bereits in dieser Einheit).</p>';
}
const zeile=e=>`${e.name} ${e.saetze}x${e.min}-${e.max}${e.zeit?'s':''}`;

// Sätze je Muskelgruppe: geplant je Einheit und erledigt in den letzten 7 Tagen
function volumen(){
  const einheiten=Object.keys(S.programm),z={};
  const add=(n,feld,x)=>{const g=GRUPPE(n);z[g]??={};z[g][feld]=(z[g][feld]||0)+x};
  for(const k of einheiten) for(const line of S.programm[k]){const e=parse(line);add(e.name,'p'+k,e.saetze)}
  for(const e of S.verlauf){
    if(!e.datum||!e.saetze) continue;
    const alter=(Date.parse(today())-Date.parse(e.datum))/864e5;
    if(alter>=0&&alter<7) for(const [n,l] of Object.entries(e.saetze)) add(n,'ist',l.length);
  }
  return {einheiten,z};
}
function saetzeSeite(){
  seite('verlauf');
  const {einheiten,z}=volumen();
  app.innerHTML=`<button class="zurueck" data-act="liste">‹ Verlauf</button><h1>Sätze je Muskelgruppe</h1><div class="card"><table>
<tr><td class="mut">Gruppe</td><td class="mut">7 Tage</td>${einheiten.map(k=>`<td class="mut">Plan ${esc(k)}</td>`).join('')}</tr>
${[...Object.keys(UEBUNGEN),'Eigene'].filter(g=>g!=='Eigene'||z[g]).map(g=>`<tr><td>${g}</td><td><b>${z[g]?.ist||0}</b></td>${einheiten.map(k=>`<td>${z[g]?.['p'+k]||0}</td>`).join('')}</tr>`).join('')}
</table></div><p class="mut">Richtwert für Muskelaufbau: etwa 10 Sätze je Muskelgruppe und Woche (<a href="https://acsm.org/resistance-training-guidelines-update-2026/" target="_blank" rel="noopener">ACSM 2026</a>). Jede Übung zählt hier nur für ihre Hauptgruppe; mitarbeitende Muskeln (z. B. Trizeps beim Drücken) sind nicht eingerechnet.</p>`;
}
function koerperSeite(){
  seite('koerper');
  const l=S.koerper||[];
  const block=(feld,titel,einheit)=>{
    const pts=l.filter(x=>x[feld]!=null).map(x=>({datum:x.datum,kg:x[feld]}));
    return `<div class="card"><h2>${titel} (${einheit})</h2>${chart(pts,titel+' in '+einheit,einheit)}</div>`;
  };
  app.innerHTML=`<header><h1>Körper</h1></header>
<div class="card"><label>Körpergewicht (kg)<input id="kkg" inputmode="decimal"></label><label>Bauchumfang (cm)<input id="kcm" inputmode="decimal"></label><button class="big" data-act="kneu">Für heute speichern</button></div>
${block('kg','Körpergewicht','kg')}${block('umfang','Bauchumfang','cm')}
<div class="card"><table>${l.slice().reverse().map(x=>`<tr><td>${day(x.datum)}</td><td>${x.kg!=null?fmt(x.kg)+' kg':'–'}</td><td>${x.umfang!=null?fmt(x.umfang)+' cm':'–'}</td><td><button class="sec" data-act="kweg" data-n="${esc(x.datum)}" aria-label="Eintrag löschen">×</button></td></tr>`).join('')}</table></div>`;
}

// Aktiver Reiter; leer = Leiste ausblenden (Training und Auswahl)
function seite(tab){
  document.body.dataset.tab=S.programm?tab:'';
  for(const b of document.querySelectorAll('#nav button')) b.setAttribute('aria-current',b.dataset.tab===tab?'page':'false');
}
const IMPORT='<label class="btn zeile">Daten importieren<input type="file" id="file" accept=".json,application/json" hidden></label>';
function start(){
  seite('training');
  app.innerHTML=`<header><h1 class="logo">Training</h1>${S.programm?'<button class="icon" data-act="menu" aria-label="Menü">⋯</button>':''}</header>`;
  if(!S.programm){
    app.innerHTML+='<div class="card">Noch keine Daten. Importiere deine Datei <b>trainingsdaten.json</b>. Sie bleibt nur auf diesem Gerät.</div>'+IMPORT+'<div class="card">Noch keine Datei? Starte mit zwei leeren Einheiten und wähle deine Übungen selbst.</div><button class="big" data-act="leer">Neu starten ohne Datei</button>';
    return;
  }
  app.innerHTML+=`<div class="kreise">${Object.keys(S.programm).map(k=>`<button data-act="start" data-k="${esc(k)}" aria-label="Einheit ${esc(k)} starten"><span class="ring"><span>${esc(k.slice(0,2))}</span></span>Einheit ${esc(k)}</button>`).join('')}<button data-act="neueinheit"><span class="ring neu"><span>+</span></span>Neu</button></div>`;
  if(S.entwurf) app.innerHTML+=`<button class="big" data-act="weiter">Einheit ${esc(S.entwurf.einheit)} fortsetzen</button>`;
  for(const [k,l] of Object.entries(S.programm)){
    const last=S.verlauf.filter(e=>e.einheit===k).pop();
    app.innerHTML+=`<article class="card"><div class="kopf"><span class="ring klein"><span>${esc(k.slice(0,2))}</span></span><div><h2>Einheit ${esc(k)}</h2><div class="mut">${last?'Zuletzt am '+day(last.datum):'Noch nicht erfasst'} · ${l.length} Übungen</div></div></div>
<p class="mut">${l.map(x=>esc(parse(x).name)).join(' · ')}</p><button class="big" data-act="start" data-k="${esc(k)}">${l.length?'Starten':'Übungen hinzufügen'}</button></article>`;
  }
}
function menu(){
  seite('training');
  app.innerHTML=`<button class="zurueck" data-act="home">‹ Zurück</button><h1>Menü</h1><div class="liste">
${Object.keys(S.programm).map(k=>`<button class="zeile" data-act="edit" data-k="${esc(k)}">Übungen in ${esc(k)} anpassen</button>`).join('')}
<button class="zeile" data-act="neueinheit">Neue Einheit anlegen</button>
<label class="zeile">Pause<select id="pause">${[60,75,90].map(s=>`<option value="${s}" ${s===S.pause?'selected':''}>${s} s</option>`).join('')}</select></label>
<button class="zeile" data-act="export">Sicherung speichern</button>${IMPORT}</div>`;
}

function training(){
  seite('');
  const d=S.entwurf;
  app.innerHTML=`<button class="zurueck" data-act="home">‹ Zurück</button><h1>Einheit ${esc(d.einheit)}</h1>`;
  S.programm[d.einheit].forEach((line,i)=>{
    const ex=parse(line),a=advice(ex,d.einheit),h=history(ex.name),last=h[h.length-1];
    const u=d.u[ex.name]??={kg:a.kg,saetze:Array.from({length:ex.saetze},()=>({kg:'',wdh:'',ok:false}))};
    const side=S.opt[ex.name]?.seite;
    while(u.saetze.length<ex.saetze) u.saetze.push({kg:'',wdh:'',ok:false});
    while(u.saetze.length>ex.saetze&&!u.saetze[u.saetze.length-1].ok) u.saetze.pop();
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
  seite('verlauf');
  const names=[...new Set(S.verlauf.flatMap(e=>Object.keys(e.gewichte_kg)))].sort((a,b)=>a.localeCompare(b,'de'));
  app.innerHTML=`<header><h1>Verlauf</h1></header><div class="liste"><button class="zeile" data-act="saetze">Sätze je Muskelgruppe</button></div><div class="liste">${names.map(n=>{
    const h=history(n),l=h[h.length-1];
    return `<button class="zeile" data-act="detail" data-n="${esc(n)}"><span class="ring klein"><span>${esc(n[0])}</span></span><span class="name">${esc(n)}<small>${esc(GRUPPE(n))}</small></span><b>${l.kg===null?'–':fmt(l.kg)+' kg'}</b></button>`;
  }).join('')}</div>`;
}
function chart(pts,label='Gewicht in kg',einheit='kg'){
  if(pts.length<2) return '<p class="mut">Für ein Diagramm sind mindestens zwei datierte Einträge nötig.</p>';
  const t=pts.map(p=>Date.parse(p.datum)),w=pts.map(p=>p.kg);
  const t0=t[0],t1=t[t.length-1]||t0+1,lo=Math.min(...w),hi=Math.max(...w),r=hi-lo||1;
  const X=v=>40+(v-t0)/(t1-t0||1)*270,Y=v=>140-(v-lo)/r*120;
  return `<svg viewBox="0 0 320 165" role="img" aria-label="${label} über die Zeit">
<g font-size="10" fill="currentColor"><text x="0" y="24">${fmt(hi)}</text><text x="0" y="143">${fmt(lo)}</text><text x="40" y="160">${day(pts[0].datum)}</text><text x="310" y="160" text-anchor="end">${day(pts[pts.length-1].datum)}</text></g>
<polyline fill="none" stroke="var(--acc)" stroke-width="2" points="${pts.map((p,i)=>X(t[i])+','+Y(p.kg)).join(' ')}"/>
${pts.map((p,i)=>`<circle cx="${X(t[i])}" cy="${Y(p.kg)}" r="3" fill="var(--acc)"><title>${day(p.datum)}: ${fmt(p.kg)} ${einheit}</title></circle>`).join('')}</svg>`;
}
function detail(n){
  seite('verlauf');
  const h=history(n),o=S.opt[n]||{};
  app.innerHTML=`<button class="zurueck" data-act="liste">‹ Verlauf</button><h1>${esc(n)}</h1>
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
document.getElementById('nav').addEventListener('click',ev=>{
  const b=ev.target.closest('button');if(!b) return;
  ({training:start,verlauf:list,koerper:koerperSeite})[b.dataset.tab]();scrollTo(0,0);
});
document.getElementById('tplus').onclick=()=>{end=Math.max(end,Date.now())+15000;clearInterval(tick);tick=setInterval(draw,250);draw()};

function valid(j){return j&&j.programm&&Object.values(j.programm).every(a=>Array.isArray(a)&&a.every(x=>typeof x==='string'))&&Array.isArray(j.verlauf)&&j.verlauf.every(e=>e&&typeof e.gewichte_kg==='object')}

app.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-act]');if(!b) return;
  const {act,k,n,j}=b.dataset,i=+b.dataset.i;
  if(act==='home') start();
  else if(act==='menu'){menu();scrollTo(0,0)}
  else if(act==='weiter') training();
  else if(act==='leer'){S.programm={A:[],B:[]};save();start()}
  else if(act==='start'&&!S.programm[k].length){edit(k);scrollTo(0,0)}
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
  else if(act==='edit'){edit(k);scrollTo(0,0)}
  else if(act==='hoch'||act==='runter'){
    const l=S.programm[k],z=i+(act==='hoch'?-1:1);
    if(z>=0&&z<l.length){[l[i],l[z]]=[l[z],l[i]];save();edit(k)}
  }else if(act==='weg'){if(confirm('Übung aus der Einheit entfernen? Der Verlauf bleibt erhalten.')){S.programm[k].splice(i,1);save();edit(k)}}
  else if(act==='neu'||act==='tausch'){ziel={k,i:act==='neu'?null:i};picker();scrollTo(0,0)}
  else if(act==='nimm'){
    const l=S.programm[ziel.k];
    const e=ziel.i===null?{saetze:3,min:8,max:12,zeit:false}:parse(l[ziel.i]);
    const zeit=/^(Plank|Seitstütz)$/.test(n);
    if(zeit!==e.zeit) Object.assign(e,zeit?{min:30,max:45}:{min:8,max:12},{zeit});
    l[ziel.i??l.length]=zeile({...e,name:n});save();edit(ziel.k);
  }else if(act==='saetze'){saetzeSeite();scrollTo(0,0)}
  else if(act==='koerper'){koerperSeite();scrollTo(0,0)}
  else if(act==='kneu'){
    const kg=num(document.getElementById('kkg').value),umfang=num(document.getElementById('kcm').value);
    if(!(kg>0)&&!(umfang>0)) return alert('Bitte mindestens einen Wert eintragen.');
    S.koerper??=[];
    let e=S.koerper.find(x=>x.datum===today());
    if(!e) S.koerper.push(e={datum:today()});
    if(kg>0) e.kg=kg;
    if(umfang>0) e.umfang=umfang;
    S.koerper.sort((a,b)=>a.datum.localeCompare(b.datum));save();koerperSeite();
  }else if(act==='kweg'){if(confirm('Eintrag löschen?')){S.koerper=S.koerper.filter(x=>x.datum!==n);save();koerperSeite()}}
  else if(act==='neueinheit'){
    const name=prompt('Name der neuen Einheit, z. B. C')?.trim();
    if(!name) return;
    if(name in S.programm||name in {}) return alert('Diesen Namen gibt es schon oder er ist nicht möglich.');
    S.programm[name]=[];save();edit(name);scrollTo(0,0);
  }else if(act==='einheitweg'){
    if(!confirm(`Einheit ${k} löschen? Der Verlauf bleibt erhalten.`)) return;
    delete S.programm[k];
    if(S.entwurf?.einheit===k){S.entwurf=null;stopTimer()}
    save();start();
  }
  else if(act==='liste'){list();scrollTo(0,0)}
  else if(act==='detail'){detail(n);scrollTo(0,0)}
  else if(act==='export'){
    const {programm,einstellungen,verlauf,opt,pause,koerper}=S;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify({programm,einstellungen,verlauf,opt,pause,koerper},null,1)],{type:'application/json'}));
    a.download=`training-sicherung-${today()}.json`;a.click();
  }
});
app.addEventListener('input',ev=>{
  const t=ev.target;
  if(t.id==='suche') treffer(t.value);
  else if(t.dataset.f){S.entwurf.u[t.dataset.n].saetze[t.dataset.j][t.dataset.f]=t.value;save()}
});
app.addEventListener('change',async ev=>{
  const t=ev.target;
  if(t.id==='pause'){S.pause=+t.value;save()}
  else if(t.dataset.ed){
    const {k,i,ed}=t.dataset,e=parse(S.programm[k][i]),v=Math.round(num(t.value));
    if(v>=1&&v<=(ed==='saetze'?10:600)){
      e[ed]=v;
      if(e.min>e.max) e[ed==='min'?'max':'min']=v;
      S.programm[k][i]=zeile(e);save();
    }
    edit(k);
  }
  else if(t.dataset.opt){
    const o=S.opt[t.dataset.n]??={};
    o[t.dataset.opt]=t.type==='checkbox'?t.checked:num(t.value);save();
  }else if(t.id==='file'&&t.files[0]){
    let j;try{j=JSON.parse(await t.files[0].text())}catch{}
    if(!valid(j)) return alert('Diese Datei hat nicht das erwartete Format.');
    if(S.verlauf.length&&!confirm('Vorhandene Daten durch den Import ersetzen?')) return;
    S={programm:j.programm,einstellungen:j.einstellungen||{},verlauf:j.verlauf,opt:j.opt||{},pause:j.pause||75,koerper:Array.isArray(j.koerper)?j.koerper.filter(x=>typeof x?.datum==='string'):[],entwurf:null};
    save();start();
  }
});
navigator.storage?.persist?.();
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
start();
