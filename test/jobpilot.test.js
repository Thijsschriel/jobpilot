import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultProfile, assess, salary, parsePilot} from '../public/model.js';
import {normalize, collect} from '../src/vacancies.js';
import {createApi} from '../src/api.js';

const raw = {id: 42, title: 'Testrecord (geen echte vacature)', location:{name:'Utrecht, Netherlands'},
  absolute_url:'https://example.test/testrecord', content:'&lt;p&gt;€17 per uur · 12 uur per week&lt;/p&gt;'};
const board = {token:'test',employer:'Testbron'};
const stamp = '2026-12-02T10:00:00Z';

test('onderscheidt een bevestigde, mogelijke en uitgesloten match',()=>{
  const job=normalize(raw,board,stamp);
  assert.equal(assess(job,defaultProfile).status,'Bevestigde match');
  const possible=assess({...job,hourly:null},defaultProfile);
  assert.equal(possible.status,'Mogelijke match');
  assert.ok(possible.missing.includes('uurloon'));
  assert.equal(assess({...job,hourly:12},defaultProfile).status,'Geen match');
  assert.equal(assess({...job,location:'Amsterdam'},defaultProfile).status,'Geen match');
  assert.equal(assess({...job,hoursMin:12,hoursMax:40},defaultProfile).status,'Mogelijke match');
  assert.equal(assess(job,{...defaultProfile,travel:30}).status,'Mogelijke match');
});

test('bewaart de originele bronlink en houdt ontbrekende publicatiedatum onbekend',()=>{
  const job=normalize(raw,board,stamp);
  assert.equal(job.url,raw.absolute_url);
  assert.equal(job.published,null);
  assert.equal(job.hourly,17);
  assert.equal(job.hoursMin,12);
  assert.equal(normalize({...raw,absolute_url:'javascript:alert(1)'},board,stamp),null);
  assert.equal(normalize({...raw,location:{name:'Paris, France'}},board,stamp),null);
});

test('ontdubbelt resultaten en registreert bronfouten',async()=>{
  const fetcher=async url=>url.includes('/adyen/')?Response.json({jobs:[raw,{...raw,id:43}]}):new Response('offline',{status:503});
  const result=await collect({fetcher,now:stamp});
  assert.equal(result.duplicates,1);
  assert.equal(result.jobs.length,1);
  assert.equal(result.sources.filter(x=>!x.ok).length,2);
});

test('de API bewaart een gesloten vacature en bewaart de index bij totale bronuitval',async()=>{
  let snapshot;
  let mode='open';
  const fetcher=async url=>mode==='offline'?new Response(null,{status:503}):Response.json(url.includes('smartrecruiters')?{content:[],totalFound:0}:{jobs:mode==='open'?[raw]:[]});
  const api=createApi({read:()=>snapshot,write:data=>{snapshot=data;},fetcher});
  const req=()=>new Request('https://jobpilot.test/api/cron',{method:'POST',headers:{authorization:'Bearer test-secret'}});
  const env={JOBPILOT_CRON_SECRET:'test-secret'};
  assert.equal((await api(req(),{})).status,401);
  const browserSearch=await api(new Request('https://jobpilot.test/api/jobs?refresh=1'));
  assert.equal(browserSearch.status,200);
  assert.equal((await browserSearch.json()).jobs.length,2);
  assert.equal((await api(req(),env)).status,200);
  assert.equal(snapshot.jobs.length,2);
  mode='closed';
  assert.equal((await api(req(),env)).status,200);
  assert.ok(snapshot.jobs.every(j=>j.closed&&j.history.length===2));
  mode='offline';
  assert.equal((await api(req(),env)).status,503);
  assert.ok(snapshot.jobs.every(j=>j.closed));
});

test('rekent reistijd mee en past de expliciete salarisfilter van Pilot toe',()=>{
  const a=salary({hourly:18,hours:12,days:2,travel:45});
  const b=salary({hourly:16.5,hours:12,days:2,travel:10});
  assert.ok(b.effective>a.effective);
  assert.deepEqual(parsePilot('Zoek een financiële bijbaan voor minimaal €17 per uur'),{query:'financ',minimum:17,sort:'score',unsupported:[]});
  assert.deepEqual(parsePilot('Alleen vrijdag binnen 15 minuten fietsen').unsupported,['reistijd','werkdagen']);
});

