import {icon} from './icons.js';
import {mountVacancyMap} from './vacancy-map.js';
import {cvEditor, cvPreview, fillFromProfile} from './cv.js';
import {defaultProfile, assess, salary, parsePilot, split, position} from './model.js';

const $ = selector=>document.querySelector(selector);
const escape = value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const currency = new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'});
const money = value=>value == null ? 'Onbekend' : currency.format(value);
const date = value=>value ? new Date(value).toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'numeric'}) : 'Onbekend';
const stored = (key,fallback)=>{try{return JSON.parse(localStorage.getItem('jobpilot:'+key) || 'null') ?? fallback;}catch{return fallback;}};
const save = (key,value)=>localStorage.setItem('jobpilot:'+key,JSON.stringify(value));
let profile = {...defaultProfile,...stored('profile',{})};
let state = {...{saved:{}, hidden:[], compare:[], tracking:{}, dna:{}, following:[], reports:[], searches:[], alerts:{}, theme:'light'},...stored('state',{})};
const bundledCatalog = null;
let catalog = bundledCatalog || {jobs:[],sources:[],checked:null};
let directory = [];
let loading = false;
let searchError = '';
let filters = {query:'',minimum:'',status:'',sort:'score',distance:'',hours:'',source:''};
let limit = 12;
let messages = [];
let activeJob = '';
let selectedMap = '';
let disposeMap;
const stages = ['Interessant','Opgeslagen','Gesolliciteerd','Uitgenodigd','Sollicitatiegesprek','Aanbod ontvangen','Afgewezen','Aangenomen'];
const menus = [
  ['Werkruimte',[['dashboard','Dashboard','grid'],['vacatures','Vacatures zoeken','search'],['ontdekken','Ontdekken','compass'],['kaart','Vacaturekaart','map']]],
  ['Mijn carrière',[['opgeslagen','Opgeslagen','save'],['vergelijken','Vergelijken','compare'],['tracker','Sollicitatietracker','box'],['cv','Cv-maker','box'],['pilot','Pilot AI','spark'],['dna','Job DNA','dna']]],
  ['Account',[['werkgevers','Werkgevers','building'],['profiel','Mijn profiel','user'],['instellingen','Instellingen','gear']]]
];
const extra = {home:'Welkom',privacy:'Privacy',calculator:'Salariscalculator',assistent:'Sollicitatieassistent',onboarding:'Onboarding'};
const pages = Object.fromEntries([...menus.flatMap(([,items])=>items.map(([id,label])=>[id,label])),...Object.entries(extra)]);
const page = ()=>Object.hasOwn(pages,location.hash.slice(1)) ? location.hash.slice(1) : 'dashboard';
const btn = (label,action,style='',symbol='')=>'<button class="btn '+style+'" data-action="'+action+'">'+(symbol?icon(symbol,17):'')+label+'</button>';
const link = (label,id,symbol='')=>'<a class="btn" href="#'+id+'">'+(symbol?icon(symbol,16):'')+label+'</a>';
const smallBtn = (label,action,symbol,on=false)=>'<button class="iconbtn '+(on?'on':'')+'" title="'+label+'" aria-label="'+label+'" data-action="'+action+'">'+icon(symbol,17)+'</button>';
const empty = (title,description,action='',symbol='search')=>'<div class="panel empty"><div><div class="tile-icon">'+icon(symbol)+'</div><h3>'+title+'</h3><p>'+description+'</p>'+action+'</div></div>';
const intro = (title,sub='',extra='')=>'<div class="intro"><div><h1>'+title+'</h1>'+(sub?'<p>'+sub+'</p>':'')+'</div>'+extra+'</div>';
const section = (title,sub='',action='')=>'<div class="section-head"><div><h2>'+title+'</h2>'+(sub?'<p>'+sub+'</p>':'')+'</div>'+action+'</div>';
const field = (label,name,value='',type='text',more='')=>'<label class="field">'+label+'<input name="'+name+'" type="'+type+'" value="'+escape(value)+'" '+more+'></label>';
const select = (label,name,value,options,form='')=>'<label class="field">'+label+'<select name="'+name+'"'+(form?' form="'+escape(form)+'"':'')+'>'+options.map(([id,title])=>'<option value="'+escape(id)+'" '+(value===id?'selected':'')+'>'+escape(title)+'</option>').join('')+'</select></label>';
const area = (label,name,value='')=>'<label class="field">'+label+'<textarea name="'+name+'" maxlength="3000">'+escape(value)+'</textarea></label>';
const notice = text=>'<div class="notice">'+text+'</div>';
const persist = ()=>save('state',state);
const toast = message=>{const el=$('#toast');el.textContent=message;el.classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('visible'),2800);};
const jobBy = id=>catalog.jobs.find(job=>job.id===id) || state.saved[id] || state.tracking[id]?.job;
const all = ()=>catalog.jobs.filter(job=>!job.closed).map(job=>({...job,match:assess(job,profile)}));
const ranked = (jobs,sort='score')=>[...jobs].sort((a,b)=>{
  const order = sort==='pay'?(b.hourly??-1)-(a.hourly??-1):sort==='career'?(b.match.career??-1)-(a.match.career??-1):sort==='recent'?Date.parse(b.published||b.firstSeen)-Date.parse(a.published||a.firstSeen):b.match.score-a.match.score;
  return order || (state.dna[b.sector]||0)-(state.dna[a.sector]||0) || a.title.localeCompare(b.title);
});
const relevant = ()=>ranked(all().filter(job=>job.match.status!=='Geen match'&&!state.hidden.includes(job.id)));
const today = value=>Boolean(value)&&new Date(value).toLocaleDateString('en-CA',{timeZone:'Europe/Amsterdam'})===new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Amsterdam'});
const headingDate = ()=>new Date().toLocaleDateString('nl-NL',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Amsterdam'});
const statusOptions = [['','Alle statussen'],['Bevestigde match','Bevestigde match'],['Mogelijke match','Mogelijke match'],['Geen match','Geen match']];
const sortOptions = [['score','Beste match'],['pay','Hoogste uurloon'],['career','Hoogste carrièrewaarde'],['recent','Onlangs gevonden']];
function navigation(id,label,symbol) {
  return '<a class="navitem '+(id===page()?'current':'')+'" '+(id===page()?'aria-current="page"':'')+' href="#'+id+'" title="'+label+'" aria-label="'+label+'">'+icon(symbol)+'<span>'+label+'</span></a>';
}

function render() {
  disposeMap?.();
  disposeMap=undefined;
  document.documentElement.dataset.theme = state.theme;
  $('#side').innerHTML = '<a class="brand" href="#home" aria-label="JobPilot startpagina"><img src="/icon.svg" alt=""><span>JobPilot</span></a><nav aria-label="Hoofdnavigatie">'+menus.map(([title,items])=>'<div class="navgroup"><div class="nav-title">'+title+'</div>'+items.map(x=>navigation(...x)).join('')+'</div>').join('')+'</nav><div class="side-end"><button aria-label="Thema wisselen" data-action="theme">'+icon(state.theme==='dark'?'sun':'moon',17)+'<span>'+(state.theme==='dark'?'Licht thema':'Donker thema')+'</span></button><a href="#privacy">Privacy</a></div>';
  $('#top').innerHTML = '<div class="crumb"><span>Werkruimte</span>'+icon('chevron',13)+'<strong>'+pages[page()]+'</strong></div><div class="toolbar">'+smallBtn('Meldingen','notifications','bell')+'<a class="top-profile" href="#profiel"><span class="avatar">JP</span><span>Mijn profiel<small>'+escape(profile.city)+'</small></span></a></div>';
  $('#mobile').innerHTML = [menus[0][1][0],menus[0][1][1],menus[0][1][2],menus[1][1][0],['instellingen','Meer','gear']].map(x=>navigation(...x)).join('');
  $('#content').innerHTML = (views[page()]||dashboard)();
  bindView();
}

function card(job,{swipe=false}={}) {
  const match=job.match || assess(job,profile);
  const flag=match.status==='Geen match'?'bad':match.status==='Mogelijke match'?'possible':'';
  const label=job.closed?'Gesloten':match.status+' · '+match.score+'%';
  const location=escape(job.location)+(match.km==null?'':' · '+match.km+' km');
  const pay=job.hourly==null?'Loon onbekend':money(job.hourly)+' per uur';
  const hours=job.hoursMin==null?'Uren onbekend':job.hoursMin+(job.hoursMax!==job.hoursMin?'–'+job.hoursMax:'')+' uur per week';
  return `<article class="job vacancy-card ${swipe?'single':''}" data-job="${escape(job.id)}">
    <div class="vacancy-body">
      <div class="vacancy-heading">
        <div class="vacancy-employer-icon" aria-hidden="true">${escape(job.company.slice(0,2).toUpperCase())}</div>
        <div><h3><button type="button" class="vacancy-title" data-action="detail">${escape(job.title)}</button></h3>
        <p class="vacancy-employer">${escape(job.company)}</p></div>
        ${smallBtn('Bewaar vacature','save','save',Boolean(state.saved[job.id]))}
      </div>
      <dl class="vacancy-facts">
        <div><dt aria-label="Locatie">${icon('pin',16)}</dt><dd>${location}</dd></div>
        <div><dt aria-label="Uurloon">${icon('euro',16)}</dt><dd>${pay}</dd></div>
        <div><dt aria-label="Werkuren">${icon('clock',16)}</dt><dd>${hours}</dd></div>
      </dl>
      <button type="button" class="score vacancy-status ${flag}" data-action="why" title="Bekijk de onderbouwing">${label}</button>
    </div>
    <footer class="vacancy-footer">
      <span class="vacancy-date" title="${escape(job.source)}">${job.published?'Gepubliceerd op '+date(job.published):'Publicatiedatum onbekend'}</span>
      <div class="vacancy-actions">
        ${smallBtn('Vergelijk vacature','compare','compare',state.compare.includes(job.id))}
        ${smallBtn('Niet interessant','hide','x')}
        <a class="btn" href="${escape(job.url)}" target="_blank" rel="noopener noreferrer">Solliciteer</a>
      </div>
    </footer>
  </article>`;
}

function dashboard() {
  const jobs = all();
  const matches = relevant();
  const fresh = jobs.filter(j=>today(j.firstSeen));
  const pay = jobs.map(j=>j.hourly).filter(n=>n!=null);
  const metric = (label,value,symbol,color='')=>'<div class="metric"><div class="tile-icon '+color+'">'+icon(symbol,19)+'</div><div><span class="label">'+label+'</span><strong>'+value+'</strong></div></div>';
  const list = loading ? '<div class="skeleton"></div><div class="skeleton"></div>' : matches.length ? matches.slice(0,4).map(j=>card(j)).join('') : empty(catalog.checked?'Geen passende vacatures gevonden':'Je beste matches verschijnen hier',catalog.checked?'Bekijk alle gevonden vacatures of pas je profiel handmatig aan.':'Start een zoekopdracht om actuele vacatures uit de aangesloten bronnen op te halen.',catalog.checked?link('Bekijk alle vacatures','vacatures'):btn('Vacatures ophalen','search','','search'));
  return intro('Jouw dashboard','Dit is jouw persoonlijke overzicht van passende vacatures en sollicitaties.','<time class="date">'+icon('clock',15)+headingDate()+'</time>')+
    '<section class="panel dashboard-search"><div><h2>Vacatures zoeken</h2><p class="small">'+(loading?'Actuele vacatures ophalen bij de aangesloten bronnen.':'Zoek actuele vacatures op basis van je profiel.')+'</p></div>'+btn(loading?'Bezig met zoeken…':'Vind mijn beste baan','search','primary','search')+'</section>'+
    '<div class="metrics">'+metric('Nieuwe vacatures',fresh.length,'box')+metric('Bevestigde matches',jobs.filter(j=>j.match.status==='Bevestigde match').length,'target','green')+metric('Gem. bevestigd uurloon',pay.length?money(pay.reduce((a,b)=>a+b)/pay.length):'—','euro','gold')+metric('Opgeslagen vacatures',Object.keys(state.saved).length,'save','purple')+'</div>'+
    '<div class="dashboard-grid"><section class="stack">'+section('Beste matches','Op basis van jouw persoonlijke profiel',link('Alle vacatures','vacatures'))+(searchError?notice(escape(searchError)):'')+list+'</section><aside class="stack"><div class="panel daily"><div class="inline"><div class="tile-icon">'+icon('spark',18)+'</div><h2>JobPilot Daily</h2></div><p>'+dailySummary(fresh)+'</p>'+btn('Bekijk je dagoverzicht','daily','','clock')+'</div><div class="panel"><div class="section-head"><h2>Mijn zoekprofiel</h2><a class="textbtn" href="#profiel">Bewerken</a></div><div class="quickline"><span>Woonplaats</span><b>'+escape(profile.city)+'</b></div><div class="quickline"><span>Zoekradius</span><b>'+escape(profile.distance)+' km</b></div><div class="quickline"><span>Minimaal uurloon</span><b>'+money(+profile.minimum)+'</b></div><div class="quickline"><span>Werkuren</span><b>'+escape(profile.hoursMin)+'–'+escape(profile.hoursMax)+' uur</b></div></div><div class="panel"><h2>Vacatures per sector</h2>'+sectorBars(jobs)+'</div></aside></div>';
}

function hero() {
  return '<section class="hero"><div class="orbit"></div><div class="rings" aria-hidden="true">'+icon('send')+'</div><span class="star one" aria-hidden="true">✦</span><span class="star two" aria-hidden="true">✦</span><span class="star three" aria-hidden="true">✧</span><div class="hero-content"><span class="hero-tag">'+icon('spark',13)+' Jouw persoonlijke vacatureassistent</span><h2>Stop met zoeken.<br>Begin met vinden.</h2><p>Ontdek vacatures die aansluiten op jouw profiel, salariswensen en ambities.</p>'+btn(loading?'Vacaturebronnen raadplegen…':'Vind mijn beste baan','search','cta','search')+(loading?'<div class="progress" role="status">Actuele vacatures ophalen bij de aangesloten bronnen.</div>':'')+'</div></section>';
}

function sectorBars(jobs) {
  const counts={};
  for(const job of jobs) if(job.sector) counts[job.sector]=(counts[job.sector]||0)+1;
  const list=Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,6);
  return list.length?bars(list,Math.max(1,...list.map(x=>x[1]))):'<p class="small">Nog geen sectorgegevens beschikbaar.</p>';
}
function bars(values,max) {
  return '<div class="bars">'+values.map(([key,n])=>'<label class="bar"><span>'+escape(key)+'</span><meter min="0" max="'+max+'" value="'+Math.max(0,+n||0)+'"></meter><b>'+escape(n)+'</b></label>').join('')+'</div>';
}
const dailySummary = fresh=>fresh.length ? fresh.length+' vacatures vandaag voor het eerst gevonden.' : 'Vandaag zijn er nog geen nieuwe vacatures gevonden.';
function filtered() {
  const query=filters.query.trim().toLowerCase();
  return ranked(all().filter(j=>!state.hidden.includes(j.id) &&
    (!query||[j.title,j.company,j.location,j.description].join(' ').toLowerCase().includes(query)) &&
    (!filters.minimum||j.hourly!=null&&j.hourly>=+filters.minimum) &&
    (!filters.distance||j.match.km!=null&&j.match.km<=+filters.distance) &&
    (!filters.hours||j.hoursMin!=null&&j.hoursMin<=+filters.hours&&j.hoursMax>=+filters.hours) &&
    (!filters.source||j.token===filters.source) && (!filters.status||j.match.status===filters.status)),filters.sort);
}
function jobSearch() {
  const jobs=filtered();
  const sources=[['','Alle bronnen'],...directory.map(s=>[s.token,s.employer])];
  const visible=Math.min(limit,jobs.length);
  const resultText=loading?'Vacatures ophalen…':jobs.length===1?'1 vacature':jobs.length?`1–${visible} van ${jobs.length} vacatures`:'0 vacatures';
  const open=matchMedia('(min-width: 760px)').matches?' open':'';
  return `<div class="vacancy-directory">
    <div class="vacancy-page-heading">
      <div><h1>Vacatures</h1><p>${catalog.checked?(catalog.reserve?'Opgeslagen versie van ':'Laatst opgehaald op ')+date(catalog.checked):'Vacatures van aangesloten werkgevers'}</p></div>
      <div class="actions">${bundledCatalog?'<a class="btn" href="/vacatures">Vacatures direct bekijken</a>':''}${btn(loading?'Bezig met zoeken…':'Ververs vacatures','search','','search')}</div>
    </div>
    <div class="vacancy-layout">
      <details class="vacancy-filters"${open}>
        <summary>${icon('filter',18)} Filters</summary>
        <form id="filters" class="vacancy-filter-form">
          <fieldset><legend>Locatie</legend>
            <p class="small distance-origin">Vanaf ${escape(profile.city)}</p>
            ${field('Max. afstand (km)','distance',filters.distance,'number','min="0" step="1"')}
          </fieldset>
          <fieldset><legend>Salaris en uren</legend>
            ${field('Min. € per uur','minimum',filters.minimum,'number','min="0" step="0.01"')}
            ${field('Uren per week','hours',filters.hours,'number','min="1" max="60"')}
          </fieldset>
          <fieldset><legend>Match en bron</legend>
            ${select('Matchstatus','status',filters.status,statusOptions)}
            ${select('Bron','source',filters.source,sources)}
          </fieldset>
          <div class="actions">${btn('Filteren','filters','primary')}${btn('Wis filters','clear')}</div>
        </form>
      </details>
      <section class="vacancy-results" aria-label="Zoekresultaten" aria-busy="${loading}">
        <div class="vacancy-search-row">
          <label class="vacancy-search-field">${icon('search',18)}<input form="filters" name="query" type="search" aria-label="Zoek vacatures" placeholder="Functie, bedrijf of plaats" value="${escape(filters.query)}"></label>
          <button type="submit" class="btn" form="filters" data-action="filters">Zoeken</button>
        </div>
        <div class="vacancy-results-bar">
          <p id="vacancy-count" role="status" tabindex="-1">${resultText}</p>
          ${select('Sorteren','sort',filters.sort,sortOptions,'filters')}
        </div>
        ${searchError?notice(escape(searchError)):''}
        ${loading&&!catalog.checked?'<div class="vacancy-grid"><div class="skeleton"></div><div class="skeleton"></div></div>':
          jobs.length?'<div class="vacancy-grid">'+jobs.slice(0,limit).map(j=>card(j)).join('')+'</div>':
          empty('Geen vacatures gevonden',catalog.checked?(filters.minimum||filters.hours?'De loon- en urenfilters tonen alleen vacatures waarvoor de bron die gegevens vermeldt.':'Zoek op een andere term of wis je filters.'):'Haal eerst actuele vacatures op.',catalog.checked?btn('Wis filters','clear'):btn('Vacatures ophalen','search','primary'))}
        ${jobs.length>limit?'<div class="bottomline">'+btn('Toon meer vacatures','more')+'</div>':''}
      </section>
    </div>
  </div>`;
}

function details(job,whyOnly=false) {
  const match=assess(job,profile);
  const assessment='<h3>Waarom deze match?</h3><p>'+escape(match.status)+' · '+match.score+'%'+(match.missing.length?' · Nog te controleren: '+escape(match.missing.join(', ')):'')+'</p><div class="bars">'+match.factors.map(f=>'<div class="quickline"><span>'+f.label+' ('+f.weight+'%)</span><b>'+(f.value===null?'Onbekend':Math.round(Number(f.value)*100)+'%')+'</b></div>').join('')+'</div><p>Profielaansluiting: '+escape(match.related.join(', ')||'Geen trefwoordovereenkomst')+'. Carrièrewaarde: '+(match.career??'onbekend')+(match.career==null?'':'% (indicatie op basis van interessegebieden).')+'</p><p>Vraag de werkgever naar de vaste uren, loonopbouw en mogelijkheden om door te groeien.</p>';
  const content='<p>'+escape(job.company)+' · '+escape(job.location)+'</p><hr>'+assessment+
    (whyOnly?'':'<hr><h3>Vacaturetekst</h3><p class="details">'+escape(job.description||'De bron stuurde geen omschrijving mee.')+'</p><hr><h3>Bron en geschiedenis</h3><p>'+escape(job.source)+' · Gecontroleerd op '+date(job.checked)+'</p><p>Gepubliceerd op '+date(job.published)+'</p><p>Afstand: '+(match.km==null?'onbekend':match.km+' km hemelsbreed tussen plaatscentra')+'. Reistijd: onbekend.</p><ul>'+(job.history||[]).map(h=>'<li>'+date(h.at)+' · '+escape(h.event)+'</li>').join('')+'</ul>');
  dialog(escape(job.title),'<div data-job="'+escape(job.id)+'">'+content+'<hr><div class="actions"><a class="btn primary" href="'+escape(job.url)+'" target="_blank" rel="noopener noreferrer">Naar originele vacature</a>'+btn('Voeg toe aan tracker','track')+btn('Bereid sollicitatie voor','prepare')+btn('Onjuistheid noteren','report')+'</div></div>');
}

function comparePage() {
  const jobs=state.compare.map(jobBy).filter(Boolean);
  if(!jobs.length) return intro('Vacatures vergelijken','Zet maximaal vier vacatures naast elkaar.')+empty('Je vergelijking is leeg','Gebruik de vergelijkingsknop op een vacaturekaart.',link('Vacatures zoeken','vacatures'),'compare');
  const get=(job,key)=>assess(job,profile)[key];
  const rows=[
    ['Werkgever',j=>escape(j.company)],['Locatie',j=>escape(j.location)],['Uurloon',j=>money(j.hourly)],['Uren',j=>j.hoursMin==null?'Onbekend':j.hoursMin+'–'+j.hoursMax],
    ['Maandloon',j=>j.hoursMin!=null&&j.hoursMin===j.hoursMax&&j.hourly!=null?money(salary({hourly:j.hourly,hours:j.hoursMin}).month)+' (berekend)':'Onbekend'],
    ['Afstand',j=>get(j,'km')==null?'Onbekend':get(j,'km')+' km hemelsbreed'],['Reiskosten / reistijd',()=> 'Onbekend'],['Effectief uurloon',()=> 'Zie salariscalculator'],
    ['Carrièrewaarde',j=>get(j,'career')==null?'Onbekend':get(j,'career')+'% (indicatie)'],['Matchscore',j=>get(j,'score')+'% · '+get(j,'status')]
  ];
  const best = jobs.filter(j=>get(j,'status')!=='Geen match').sort((a,b)=>get(b,'score')-get(a,'score'))[0];
  return intro('Vacatures vergelijken','Beoordeel salaris, werkuren en persoonlijke aansluiting.',link('Salariscalculator','calculator','euro'))+'<div class="stack">'+(best?notice(escape(best.title)+' scoort het hoogst onder de geselecteerde vacatures zonder vastgestelde uitsluitingsgrond. Bekijk de ontbrekende gegevens bij elke vacature.'):'')+'<div class="panel tablewrap"><table><thead><tr><th>Kenmerk</th>'+jobs.map(j=>'<th data-job="'+escape(j.id)+'">'+escape(j.title)+'<div>'+btn('Verwijder','compare')+'</div></th>').join('')+'</tr></thead><tbody>'+rows.map(([title,getter])=>'<tr><th>'+title+'</th>'+jobs.map(j=>'<td>'+getter(j)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></div>';
}

function profilePage() {
  return intro(page()==='onboarding'?'Stel je zoekprofiel in':'Mijn profiel','Bepaal welke vacatures JobPilot voor je beoordeelt.')+'<form class="panel form-grid" id="profile">'+
    field('Woonplaats','city',profile.city,'text','required maxlength="60"')+field('Maximale afstand in km','distance',profile.distance,'number','min="0" max="200"')+
    field('Maximale reistijd in minuten','travel',profile.travel,'number','min="0" max="300"')+field('Minimaal bruto uurloon','minimum',profile.minimum,'number','min="0" step="0.01"')+
    field('Min. uren per week','hoursMin',profile.hoursMin,'number','required min="1" max="60"')+field('Max. uren per week','hoursMax',profile.hoursMax,'number','required min="1" max="60"')+
    field('Opleiding en niveau','education',profile.education)+field('Vervoer','transport',profile.transport)+field('Gewenste werkdagen','days',profile.days)+field('Thuiswerken','remote',profile.remote)+
    field('Flexibiliteit','flexibility',profile.flexibility)+field('Arbeidsvoorwaarden (komma’s)','benefits',profile.benefits)+area('Werkervaring','experience',profile.experience)+area('Vaardigheden (komma’s)','skills',profile.skills)+area('Interessegebieden (komma’s)','interests',profile.interests)+
    '<div class="wide"><h2>Weging matchscore</h2><p class="small">De vijf gewichten moeten samen 100% zijn.</p></div>'+['Salaris','Werkuren','Aansluiting op profiel','Afstand en reistijd','Arbeidsvoorwaarden'].map((name,i)=>field(name,'weight'+i,profile.weights[i],'number','required min="0" max="100"')).join('')+'<div class="wide">'+btn('Profiel opslaan','profile','primary','check')+'</div></form>';
}

function savedPage() {
  const saved=Object.values(state.saved).map(job=>jobBy(job.id)||job);
  return intro('Opgeslagen vacatures','Vind je favorieten terug, ook als je offline bent.')+(saved.length?'<div class="cards">'+saved.map(j=>card(j)).join('')+'</div>':empty('Nog geen favorieten','Klik op het bladwijzericoon om een vacature te bewaren.',link('Vacatures zoeken','vacatures'),'save'));
}
function discovery() {
  const job=relevant().find(j=>!state.saved[j.id]);
  return intro('Ontdek vacatures','Veeg naar rechts om te bewaren of naar links om deze vacature over te slaan.')+(job?card(job,{swipe:true})+'<div class="actions bottomline" data-job="'+escape(job.id)+'" style="justify-content:center">'+btn('Niet interessant','hide','','x')+btn('Bewaar en ga verder','save','primary','check')+'</div>':empty('Geen nieuwe kaarten beschikbaar','Een nieuwe zoekopdracht kan extra vacatures opleveren.',btn('Vacatures ophalen','search','primary'),'compass'));
}

function tracker() {
  return intro('Sollicitatietracker','Verplaats een kaart of wijzig de status via de keuzelijst.')+'<div class="board">'+stages.map(stage=>'<section class="column" data-stage="'+stage+'"><h3>'+stage+'</h3>'+Object.entries(state.tracking).filter(([,item])=>item.stage===stage).map(([id,item])=>'<article draggable="true" class="job" data-job="'+escape(id)+'"><h3>'+escape(item.job.title)+'</h3><p class="small">'+escape(item.job.company)+(item.deadline?' · Deadline '+date(item.deadline):'')+'</p>'+btn('Bewerken','track')+'</article>').join('')+'</section>').join('')+'</div>';
}

function pilot() {
  return intro('Pilot AI','Zet zoekvragen om in filters en zoek in de vacaturecatalogus.')+'<section class="panel chat">'+
    (messages.length?messages.map(m=>'<div class="message '+(m.mine?'mine':'')+'">'+escape(m.text)+'</div>').join(''):'<div class="message">Waar ben je naar op zoek? Probeer bijvoorbeeld “Zoek een financiële bijbaan voor minimaal €17 per uur”.</div>')+
    '<form id="pilot-form" class="stack">'+field('Jouw bericht','message','','text','required maxlength="400"')+'<div class="actions">'+btn('Zoek met Pilot','pilot','primary','send')+link('Sollicitatieassistent','assistent','spark')+'</div></form></section>';
}
function dna() {
  const values=Object.entries(state.dna);
  return intro('Job DNA','Bekijk en pas de sectorvoorkeuren aan die worden gebruikt bij gelijke matchscores.')+'<div class="stack"><div class="panel">'+(values.length?bars(values.sort((a,b)=>b[1]-a[1]),Math.max(1,...values.map(x=>+x[1]||0))):'<p>Bekijk, bewaar of wijs vacatures af om sectorvoorkeuren op te bouwen.</p>')+'</div><form id="dna-form" class="panel form-grid">'+values.map(([k,v])=>field(escape(k),'sector:'+escape(k),v,'number','min="-100" max="100"')).join('')+field('Sector toevoegen','newSector','','text','maxlength="100"')+field('Voorkeurssterkte','newValue','1','number','min="-100" max="100"')+'<div class="actions wide">'+btn('Voorkeuren opslaan','dna','primary')+btn('Reset Job DNA','resetDna')+'</div></form></div>';
}
function employers() {
  const jobs=all();
  return intro('Werkgevers ontdekken','Volg aangesloten werkgevers en bekijk welke Nederlandse vacatures hun bron vermeldt.')+'<div class="cards">'+directory.map(e=>{
    const open=jobs.filter(j=>j.token===e.token);
    return '<article class="panel stack" data-employer="'+escape(e.token)+'"><div class="inline"><div class="tile-icon">'+icon('building')+'</div><h2>'+escape(e.employer)+'</h2></div><p>'+ (open.length?open.length+' gevonden openstaande vacatures':'Geen openstaande vacature gevonden in de lokale catalogus')+'</p><div class="actions"><a class="btn" target="_blank" rel="noopener noreferrer" href="'+escape(e.url)+'">Carrièrepagina</a>'+btn(state.following.includes(e.token)?'Ontvolgen':'Volg werkgever','follow','primary')+(open.length?btn('Vacatures bekijken','employerJobs'):'')+'</div></article>';
  }).join('')+'</div>';
}

function mapPage() {
  const jobs=filtered().filter(j=>position(j.location));
  const options=jobs.map(j=>[j.id,j.title+' · '+j.location]);
  const selected=jobs.find(j=>j.id===selectedMap)||jobs[0];
  const map='<div id="vacancy-map" class="map" role="region" aria-label="Kaart met vacaturelocaties"></div>';
  const summary=catalog.checked?`${jobs.length} ${jobs.length===1?'vacature':'vacatures'} met een bekende locatie binnen de actieve filters.`+(catalog.reserve?' Opgeslagen versie van '+date(catalog.checked)+'.':''):loading?'Vacatures ophalen…':'Er zijn nog geen vacatures opgehaald.';
  return intro('Vacaturekaart','Klik op een marker om de vacatures op die locatie te zien. Markers staan op het plaatscentrum.',btn('Ververs vacatures','search','','search'))+
    '<div class="panel stack"><p role="status">'+summary+'</p>'+(searchError?notice(escape(searchError)):'')+
    (selected?select('Vacaturelocatie','map',selected.id,options):catalog.checked?btn('Wis filters','clear'):'')+
    map+(selected?card(selected):'')+link('Salaris- en afstandsfilters','vacatures','filter')+'</div>';
}

function settings() {
  return intro('Instellingen','Beheer de gegevens die JobPilot in deze browser bewaart.')+'<div class="stack"><div class="panel"><h2>Navigatie</h2><div class="actions">'+menus.flatMap(([,m])=>m).filter(([id])=>!['instellingen','dashboard','vacatures','ontdekken','opgeslagen'].includes(id)).map(([id,label,symbol])=>link(label,id,symbol)).join('')+'</div></div><div class="panel"><h2>Gegevens en weergave</h2><div class="actions">'+btn('Thema wisselen','theme','','moon')+btn('Gegevens exporteren','export','','save')+btn('Lokale gegevens wissen','confirmReset','','x')+link('Privacy','privacy','shield')+'</div></div><div class="panel"><h2>Vacaturebronnen</h2>'+directory.map(s=>'<div class="source-row"><span>'+escape(s.employer)+'</span><span class="small">'+escape(catalog.sources.find(x=>x.token===s.token)?.ok===false?'Tijdelijk onbereikbaar':catalog.sources.some(x=>x.token===s.token)?'Gecontroleerd':'Nog niet gecontroleerd')+'</span></div>').join('')+'</div></div>';
}

function calculator() {
  const input=(label,name,value,min=0,max='')=>field(label,name,value,'number','required min="'+min+'" '+(max===''?'':'max="'+max+'"')+' step="any"');
  return intro('Salariscalculator','Bereken bruto bedragen en de waarde per besteed uur op basis van je eigen invoer.')+'<form id="salary-form" class="panel form-grid">'+input('Bruto uurloon (€)','hourly',15)+input('Uren per week','hours',12,0,60)+input('Werkdagen per week','days',2,0,7)+input('Reistijd enkele reis (min)','travel',0,0,300)+input('Vakantiegeld (%) buiten basisloon','holiday',0,0,100)+input('Reisvergoeding per jaar (€)','travelPay',0)+input('Overige jaarlijkse toeslagen (€)','extra',0)+'<div class="wide">'+btn('Bereken salaris','salary','primary','euro')+'</div><div id="salary-output" class="wide" aria-live="polite"></div></form>';
}
function assistant() {
  const jobs=all().concat(Object.values(state.saved)).filter((j,i,list)=>i===list.findIndex(x=>x.id===j.id));
  return intro('Sollicitatieassistent','Maak een concept met feiten uit je profiel en de geselecteerde vacature.')+'<form id="assistant-form" class="panel stack">'+select('Vacature','job',activeJob,[['','Selecteer een vacature'],...jobs.map(j=>[j.id,j.title+' · '+j.company])])+select('Voorbereiding','kind','motivatie',[['motivatie','Motivatiebrief'],['cv','Cv aanpassen'],['gesprek','Sollicitatiegesprek'],['vragen','Vragen voor werkgever'],['email','Professionele e-mail'],['loon','Salarisonderhandeling']])+btn('Maak concept','assistant','primary','spark')+'<div id="assistant-output" aria-live="polite"></div></form>';
}
function privacy() {
  return intro('Privacy','Lees welke gegevens deze versie gebruikt.')+'<div class="panel stack"><p>Je profiel, cv-concept, favorieten, sollicitaties en notities worden in de opslag van deze browser bewaard. Via Instellingen kun je ze exporteren en wissen. Personen met toegang tot dit browserprofiel kunnen de gegevens inzien.</p><p>De server haalt openbare vacaturegegevens op bij aangesloten werkgeversborden. Als je de kaart opent, haalt je browser de kaart bij OpenStreetMap op. Pilot verwerkt je zoektekst in je browser.</p>'+link('Instellingen','instellingen')+'</div>';
}

function cvPage() {
  return intro('Cv-maker','Maak een cv met je ervaring, opleiding en kwaliteiten.')+cvEditor(state.cv||{},{escape,field,area});
}

const views={dashboard,home:()=>intro('Welkom bij JobPilot','Vind vacatures die passen bij wat jij zoekt.')+hero()+'<div class="bottomline">'+link('Stel je zoekprofiel in','onboarding','user')+'</div>',vacatures:jobSearch,vergelijken:comparePage,profiel:profilePage,onboarding:profilePage,opgeslagen:savedPage,ontdekken:discovery,tracker,cv:cvPage,pilot,dna,werkgevers:employers,kaart:mapPage,instellingen:settings,calculator,assistent:assistant,privacy};
function dialog(title,content) {
  const box=$('#dialog');
  box.innerHTML='<div class="section-head"><h2>'+title+'</h2>'+smallBtn('Sluiten','close','x')+'</div>'+content;
  if(!box.open) box.showModal();
}
async function apiJson(url,options) {
  const response=await fetch(url,options);
  if(response.status===401 || response.status===403) throw new Error('Je hebt geen toegang tot de vacatureserver. Vernieuw de pagina en meld je zo nodig opnieuw aan.');
  if(!response.headers.get('content-type')?.includes('application/json')) throw new Error('De vacatureserver is tijdelijk niet bereikbaar. Probeer het opnieuw.');
  let result;
  try { result=await response.json(); } catch { throw new Error('Het antwoord van de vacatureserver kon niet worden gelezen. Probeer het opnieuw.'); }
  return {response,result};
}

async function search() {
  if(loading) return;
  loading=true;
  searchError='';
  render();
  try {
    const {response,result}=await apiJson('/api/jobs?refresh=1',{cache:'no-store',signal:AbortSignal.timeout(22000)});
    if(Array.isArray(result?.jobs) && (response.ok || (!catalog.checked && result.jobs.length))) catalog=result;
    if(!response.ok) throw new Error(result.error||'Zoeken is mislukt.');
    const failed=result.sources.filter(s=>!s.ok).map(s=>s.employer);
    if(failed.length) searchError='Bron tijdelijk niet bereikbaar: '+failed.join(', ')+'. Eerder opgehaalde resultaten kunnen nog zichtbaar zijn.';
    toast(result.jobs.filter(j=>!j.closed).length+' openstaande vacatures in de catalogus.');
  } catch(error) {
    searchError=error.message==='Failed to fetch'?'De server is tijdelijk niet bereikbaar.':error.message;
    if(catalog.reserve) searchError='Live ophalen is tijdelijk mislukt. Je ziet vacatures die op '+date(catalog.checked)+' zijn opgehaald.';
    toast(searchError);
  } finally { loading=false;render(); }
}
function learn(job,points) {
  if(job.sector) state.dna[job.sector]=Math.min(100,Math.max(-100,(Object.hasOwn(state.dna,job.sector)?Number(state.dna[job.sector]):0)+points));
}
function jobAction(action,job) {
  if(!job) return;
  const id=job.id;
  if(action==='detail'||action==='why') {learn(job,1);persist();details(job,action==='why');return;}
  if(action==='compare') {
    if(state.compare.includes(id)) state.compare=state.compare.filter(x=>x!==id);
    else if(state.compare.length<4) {state.compare.push(id);toast('Toegevoegd aan vergelijking.');}
    else {toast('Je kunt maximaal vier vacatures vergelijken.');return;}
  }
  if(action==='save') {
    if(state.saved[id]) {delete state.saved[id];toast('Verwijderd uit favorieten.');}
    else {state.saved[id]=job;learn(job,3);toast('Vacature bewaard.');}
  }
  if(action==='hide') {if(!state.hidden.includes(id)) state.hidden.push(id);learn(job,-2);toast('Vacature overgeslagen.');}
  if(action==='track') {trackDialog(job);return;}
  if(action==='prepare') {activeJob=id;$('#dialog').close();location.hash='assistent';return;}
  if(action==='report') {
    dialog('Onjuiste vacature-informatie','<form data-job="'+escape(id)+'" id="report-form" class="stack">'+area('Wat klopt er niet?','note')+'<p class="small">Deze notitie wordt lokaal opgeslagen.</p>'+btn('Bewaar notitie','reportSave','primary')+'</form>');return;
  }
  persist();
  render();
}
function trackDialog(job) {
  const item=state.tracking[job.id] || {stage:'Interessant'};
  dialog('Sollicitatie bij '+escape(job.company),'<form id="track-form" data-job="'+escape(job.id)+'" class="form-grid">'+select('Status','stage',item.stage,stages.map(s=>[s,s]))+field('Contactpersoon','contact',item.contact)+field('Deadline','deadline',item.deadline,'date')+field('Gespreksdatum','meeting',item.meeting,'date')+area('Notities','notes',item.notes)+'<div class="wide">'+btn('Bewaar sollicitatie','trackSave','primary')+'</div></form>');
}
function showDaily() {
  const jobs=all().filter(j=>today(j.firstSeen)&&today(j.published));
  const top=ranked(jobs.filter(j=>j.match.status!=='Geen match')).slice(0,5);
  const bestPay=ranked(jobs.filter(j=>j.hourly!=null),'pay')[0];
  const career=ranked(jobs.filter(j=>j.match.career>0),'career')[0];
  const followed=jobs.filter(j=>state.following.includes(j.token));
  const deadlines=Object.values(state.tracking).filter(x=>x.deadline&&Date.parse(x.deadline)>=Date.now()-86400000&&Date.parse(x.deadline)<Date.now()+7*86400000);
  dialog('JobPilot Daily','<div class="stack"><p>'+dailySummary(jobs)+'</p><p>Bestbetaald: '+(bestPay?escape(bestPay.title)+' · '+money(bestPay.hourly):'Geen bevestigd uurloon')+'<br>Hoogste carrièrewaarde: '+(career?escape(career.title):'Geen nieuwe vacature met een carrière-indicatie')+'<br>Nieuwe vacatures bij gevolgde werkgevers: '+followed.length+'</p>'+deadlines.map(x=>'<p>'+escape(x.job.title)+' · Deadline '+date(x.deadline)+'</p>').join('')+top.map(j=>card(j)).join('')+'</div>');
}
function bindView() {
  const mapContainer=$('#vacancy-map');
  if(mapContainer) disposeMap=mountVacancyMap(mapContainer,{
    jobs:filtered(),home:position(profile.city),selectedId:selectedMap,onSelect:job=>details(job)
  });
  const sort=$('.vacancy-results-bar select');
  if(sort) sort.addEventListener('change',()=>sort.form.requestSubmit());
  const cvForm=$('#cv-form');
  if(cvForm) cvForm.addEventListener('input',event=>{
    const input=event.target;
    if(!input.name) return;
    const row=input.closest('fieldset');
    const draft=state.cv ??= {};
    const item=row ? draft[row.dataset.section][Number(row.dataset.index)] : draft;
    item[input.name]=input.value;
    persist();
    $('#cv-paper').innerHTML=cvPreview(draft,escape);
  });
  for(const key of ['search']) for(const button of document.querySelectorAll('[data-action="'+key+'"]')) button.disabled=loading;
  const map=$('[name=map]');
  if(map) map.addEventListener('change',()=>{selectedMap=map.value;render();$('[name=map]')?.focus();});
  const swipe=$('.single');
  if(swipe) {
    let start=null;
    swipe.addEventListener('pointerdown',event=>{if(!event.target.closest('button,a')) start={x:event.clientX,y:event.clientY};});
    swipe.addEventListener('pointercancel',()=>{start=null;});
    swipe.addEventListener('pointerup',event=>{
      if(!start) return;
      const dx=event.clientX-start.x,dy=event.clientY-start.y;
      start=null;
      if(Math.abs(dx)>60&&Math.abs(dx)>1.5*Math.abs(dy)) jobAction(dx>0?'save':'hide',jobBy(swipe.dataset.job));
    });
  }
}
function exportData() {
  const url=URL.createObjectURL(new Blob([JSON.stringify({profile,state},null,2)],{type:'application/json'}));
  const download=document.createElement('a');
  download.href=url;
  download.download='jobpilot-gegevens.json';
  download.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const formActions=new Set(['filters','profile','pilot','dna','salary','assistant','trackSave','reportSave']);
document.addEventListener('click',event=>{
  const cvButton=event.target.closest('[data-cv]');
  if(cvButton) {
    const draft=state.cv ??= {};
    const action=cvButton.dataset.cv;
    if(action==='print') {
      if(!draft.name?.trim()) {toast('Vul je naam in voordat je het cv opslaat.');$('#cv-form [name=name]').focus();return;}
      if($('#cv-form').reportValidity()) window.print();
      return;
    }
    if(action==='profile') {
      state.cv=fillFromProfile(draft,profile);
      toast('Lege cv-onderdelen aangevuld vanuit je profiel.');
    }
    const key=cvButton.closest('[data-section]')?.dataset.section;
    if(action==='add') (draft[key] ??= []).push({});
    if(action==='remove') draft[key].splice(Number(cvButton.closest('fieldset').dataset.index),1);
    persist();
    render();
    if(action==='add') document.querySelectorAll('#cv-form [data-section="'+key+'"] [name=title]')[draft[key].length-1]?.focus();
    if(action==='remove') $('#cv-form [data-cv=add][data-section="'+key+'"]')?.focus();
    if(action==='profile') $('[data-cv=profile]')?.focus();
    return;
  }
  const button=event.target.closest('[data-action]');
  if(!button) return;
  const action=button.dataset.action;
  if(formActions.has(action)) return;
  event.preventDefault();
  const job=jobBy(button.closest('[data-job]')?.dataset.job);
  if(['detail','why','compare','save','hide','track','prepare','report'].includes(action)) {jobAction(action,job);return;}
  const token=button.closest('[data-employer]')?.dataset.employer;
  switch(action) {
    case 'search': search();break;
    case 'daily':
    case 'notifications': showDaily();break;
    case 'theme': state.theme=state.theme==='dark'?'light':'dark';persist();render();break;
    case 'close': $('#dialog').close();break;
    case 'more': limit+=12;render();break;
    case 'clear': filters={query:'',minimum:'',status:'',sort:'score',distance:'',hours:'',source:''};limit=12;render();break;
    case 'follow': state.following=state.following.includes(token)?state.following.filter(x=>x!==token):[...state.following,token];persist();render();break;
    case 'employerJobs': filters={query:'',minimum:'',status:'',sort:'score',distance:'',hours:'',source:token};location.hash='vacatures';break;
    case 'resetDna': state.dna={};persist();render();toast('Job DNA gereset.');break;
    case 'export': exportData();break;
    case 'confirmReset': dialog('Lokale gegevens wissen?','<p>Hiermee verwijder je onder meer je profiel, cv-concept, favorieten en sollicitaties uit deze browser.</p><hr>'+btn('Wis mijn lokale gegevens','reset','primary'));break;
    case 'reset': localStorage.removeItem('jobpilot:state');localStorage.removeItem('jobpilot:profile');location.reload();break;
  }
});

document.addEventListener('submit',async event=>{
  const form=event.target;
  const values=Object.fromEntries(new FormData(form));
  event.preventDefault();
  switch(form.id) {
    case 'filters':
      filters=values;limit=12;
      if(!catalog.checked) await search();
      else render();
      $('#vacancy-count')?.focus();break;
    case 'profile': {
      const weights=Array.from({length:5},(_,i)=>Number(values['weight'+i]));
      if(weights.reduce((a,b)=>a+b,0)!==100) {toast('De vijf gewichten moeten samen 100% zijn.');return;}
      if(+values.hoursMin>+values.hoursMax) {toast('Het minimum kan niet hoger zijn dan het maximum.');return;}
      if(!values.city.trim()) {toast('Vul een woonplaats in.');return;}
      profile=Object.fromEntries(Object.keys(defaultProfile).filter(key=>key!=='weights').map(key=>[key,values[key].trim()]));
      profile.weights=weights;save('profile',profile);toast('Zoekprofiel bewaard.');
      if(page()==='onboarding') location.hash='dashboard';
      break;
    }
    case 'pilot-form': {
      const parsed=parsePilot(values.message);
      if(!catalog.checked&&!loading) await search();
      filters={query:parsed.query,minimum:parsed.minimum,status:'',sort:parsed.sort,distance:'',hours:'',source:''};
      limit=12;
      const answer=filtered().length+' vacatures gevonden met de herkende filters.'+
        (parsed.unsupported.length?' Voor '+parsed.unsupported.join(', ')+' ontbreken betrouwbare filters of brongegevens.':'')+
        (!parsed.query&&!parsed.minimum&&parsed.sort==='score'?' Specificeer bijvoorbeeld een sector of minimumuurloon.':'');
      messages=[...messages,{mine:true,text:values.message},{text:answer}].slice(-12);
      state.searches=[...state.searches,values.message].slice(-20);persist();render();
      const results=document.createElement('div');
      results.className='stack bottomline';
      results.innerHTML='<div>'+link('Bekijk alle zoekresultaten','vacatures','search')+'</div>'+filtered().slice(0,3).map(j=>card(j)).join('');
      $('#content').append(results);
      break;
    }
    case 'dna-form': {
      const pairs=Object.entries(values).filter(([k])=>k.startsWith('sector:')).map(([k,v])=>[k.slice(7),Number(v)]);
      if(values.newSector.trim()) pairs.push([values.newSector.trim(),Number(values.newValue)]);
      state.dna=Object.fromEntries(pairs);persist();render();toast('Voorkeuren bewaard.');break;
    }
    case 'track-form': {
      const job=jobBy(form.dataset.job);
      if(!job || !stages.includes(values.stage)) return;
      state.tracking[job.id]={job,...values};persist();$('#dialog').close();render();toast('Sollicitatie bewaard.');break;
    }
    case 'report-form': {
      const note=values.note.trim();
      if(!note) {toast('Beschrijf eerst de onjuistheid.');return;}
      state.reports.push({jobId:form.dataset.job,note,at:new Date().toISOString()});persist();$('#dialog').close();toast('Notitie lokaal bewaard.');break;
    }
    case 'salary-form': {
      const results=salary(Object.fromEntries(Object.entries(values).map(([k,v])=>[k,Number(v)])));
      const labels={week:'Bruto weekloon',month:'Bruto maandloon',year:'Bruto jaarloon',vacation:'Vakantiegeld per jaar',total:'Totale waarde per jaar',effective:'Effectief per uur incl. reistijd'};
      $('#salary-output').innerHTML=Object.entries(labels).map(([k,label])=>'<div class="quickline"><span>'+label+'</span><b>'+money(results[k])+'</b></div>').join('')+'<p class="small">Deze bedragen volgen uit je eigen invoer. Neem vakantiegeld of toeslagen alleen apart op wanneer ze nog buiten het basisloon vallen.</p>';break;
    }
    case 'assistant-form': {
      const job=jobBy(values.job);
      if(!job) {toast('Kies een vacature.');return;}
      const skills=split(profile.skills).filter(skill=>assess(job,profile).related.includes(skill)).join(', ');
      const notes={
        motivatie:'Beste team van '+job.company+',\n\nGraag maak ik kennis voor de functie '+job.title+'. '+(profile.education?'Mijn opleidingsachtergrond is '+profile.education+'. ':'')+(skills?'Herkenbare vaardigheden uit mijn profiel zijn '+skills+'. ':'')+'Ik hoor graag welke werkzaamheden en werktijden centraal staan.\n\nMet vriendelijke groet,\n[Je naam]',
        cv:'Zet '+(skills||'vaardigheden die je kunt onderbouwen en die de vacature noemt')+' bovenaan. '+(profile.education?'Neem als opleiding op: '+profile.education+'. ':'')+'Kies voorbeelden uit je eigen ervaring en controleer de functie-eisen bij de bron.',
        gesprek:'Bereid een voorbeeld voor van je aanpak in een situatie die relevant is voor '+job.title+'. Vraag welke resultaten het team verwacht in de eerste maanden.',
        vragen:'Welke werkzaamheden hebben prioriteit? Welke uren liggen vast? Is er ruimte om ervaring op te doen met nieuwe taken?',
        email:'Onderwerp: Vraag over '+job.title+'\n\nBeste team van '+job.company+',\n\nIk las jullie vacature. Kunnen jullie aangeven welke werktijden en welk bruto uurloon bij deze functie horen?\n\nMet vriendelijke groet,\n[Je naam]',
        loon:'Vraag eerst welke salarisschaal geldt. Je huidige profielwens is '+money(+profile.minimum)+' bruto per uur. Controleer welke toeslagen, vakantiegeld en vergoedingen al in het aanbod zitten.'
      };
      $('#assistant-output').innerHTML='<label class="field">Bewerkbaar concept<textarea rows="9">'+escape(notes[values.kind])+'</textarea></label>';break;
    }
  }
});

document.addEventListener('dragstart',event=>{
  const card=event.target.closest('[draggable=true]');
  if(card) event.dataTransfer.setData('text/plain',card.dataset.job);
});
document.addEventListener('dragover',event=>{if(event.target.closest('[data-stage]')) event.preventDefault();});
document.addEventListener('drop',event=>{
  const stage=event.target.closest('[data-stage]')?.dataset.stage;
  if(!stage) return;
  event.preventDefault();
  const id=event.dataTransfer.getData('text/plain');
  if(!Object.hasOwn(state.tracking,id)) return;
  state.tracking[id].stage=stage;persist();render();
});
function fetchEmptyCatalog() {
  if(!catalog.checked && ['vacatures','kaart'].includes(page())) search();
}
window.addEventListener('hashchange',()=>{window.scrollTo(0,0);render();$('#content').focus({preventScroll:true});fetchEmptyCatalog();});
render();
Promise.allSettled([
  apiJson('/api/jobs').then(({response,result})=>{if(response.ok&&Array.isArray(result?.jobs)&&result.checked&&(!catalog.checked||result.checked>=catalog.checked)) catalog=result;}),
  apiJson('/api/sources').then(({response,result})=>{if(response.ok&&Array.isArray(result)) directory=result;})
]).then(()=>{render();fetchEmptyCatalog();});
if('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});

