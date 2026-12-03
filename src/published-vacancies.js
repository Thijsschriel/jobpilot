import {position,distance} from '../public/model.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const money = new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'});

export function renderPublishedVacancies({jobs,checked}) {
  const stamp = new Intl.DateTimeFormat('nl-NL',{dateStyle:'long',timeZone:'Europe/Amsterdam'}).format(new Date(checked));
  const origin = position('IJsselstein');
  const vacancies = jobs.filter(job=>!job.closed).map(job=>({...job,km:distance(origin,position(job.location))}))
    .sort((a,b)=>(a.km??Infinity)-(b.km??Infinity)||a.title.localeCompare(b.title,'nl'));
  const close=vacancies.filter(job=>job.km!=null&&job.km<=20);
  const links = entries=>`<div class="vacancy-grid">${entries.map(job=>{
    const location=escape(job.location)+(job.km==null?'':` · ${job.km.toLocaleString('nl-NL')} km`);
    const url=new URL(job.url);
    if(url.protocol!=='https:') return '';
    const pay=job.hourly==null?'Uurloon onbekend':money.format(job.hourly)+' per uur';
    const hours=job.hoursMin==null?'Werkuren onbekend':(job.hoursMin===job.hoursMax?job.hoursMin:job.hoursMin+'–'+job.hoursMax)+' uur per week';
    return `<article class="job vacancy-card"><div class="vacancy-body">
      <h3><a class="vacancy-title" href="${escape(url.href)}">${escape(job.title)}</a></h3>
      <p class="vacancy-employer">${escape(job.company)} · ${location}</p>
      <p class="small">${pay} · ${hours}</p>
    </div><footer class="vacancy-footer"><span class="vacancy-date">${escape(job.source)}</span><a class="btn" href="${escape(url.href)}">Bekijk bij werkgever</a></footer></article>`;
  }).join('')}</div>`;
  return `<section class="stack">
    <div class="intro"><div><h1>Vacatures</h1><p>${vacancies.length} vacatures opgehaald op ${stamp}. Afstanden vanaf IJsselstein zijn hemelsbreed.</p></div><a class="btn" href="/#vacatures">Zoeken en filteren in JobPilot</a></div>
    ${close.length?`<h2>Binnen 20 km van IJsselstein</h2>${links(close)}`:''}
    <details class="panel"><summary>Bekijk de overige vacatures (${vacancies.length-close.length})</summary><br>${links(vacancies.filter(job=>job.km==null||job.km>20))}</details>
  </section>`;
}
