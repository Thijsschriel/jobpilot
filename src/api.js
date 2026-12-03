import {collect, sourceDirectory} from './vacancies.js';

export function createApi({read, write, fetcher=fetch}) {
  let pending;
  async function refresh(tokens) {
    if (pending) return pending;
    pending = (async ()=>{
      const previous = await read();
      const result = await collect({tokens,fetcher});
      if (!result.sources.some(source=>source.ok)) {
        return {...(previous || {jobs:[]}), sources:result.sources, error:'De vacaturebronnen zijn tijdelijk niet bereikbaar.'};
      }
      const failed = result.sources.filter(s=>!s.ok).map(s=>s.token);
      const old = new Map((previous?.jobs || []).map(job=>[job.id,job]));
      const jobs = result.jobs.map(job=>{
        const prior = old.get(job.id);
        const history = prior?.history || [{at:job.checked, event:'Voor het eerst gevonden'}];
        const changes = prior ? [
          prior.hourly !== job.hourly || prior.hourlyMax !== job.hourlyMax ? 'Uurloon gewijzigd' : '',
          prior.description !== job.description ? 'Vacaturetekst gewijzigd' : '',
          prior.closed ? 'Opnieuw verschenen bij de bron' : ''
        ].filter(Boolean) : [];
        return {...job,firstSeen:prior?.firstSeen || job.checked, history:[...history,...changes.map(event=>({at:job.checked,event}))].slice(0,30)};
      });
      const ids = new Set(jobs.map(job=>job.id));
      for (const job of old.values()) {
        if (ids.has(job.id)) continue;
        if (failed.includes(job.token) || !result.sources.some(s=>s.token===job.token)) jobs.push(job);
        else if (!job.closed) jobs.push({...job,closed:result.checked,history:[...(job.history||[]),{at:result.checked,event:'Verdwenen uit het vacaturebord'}]});
        else if (Date.now()-Date.parse(job.closed) < 30*86400000) jobs.push(job);
      }
      const snapshot = {...result,jobs};
      await write(snapshot);
      return snapshot;
    })();
    try { return await pending; } finally { pending = null; }
  }

  return async function api(request, env={}) {
    const url = new URL(request.url);
    const headers = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
    const reply = (data,status=200)=>Response.json(data,{status,headers});
    if (url.pathname === '/api/sources' && request.method === 'GET') return reply(sourceDirectory);
    const refreshFromBrowser = url.pathname === '/api/jobs' && request.method === 'GET' && url.searchParams.get('refresh') === '1';
    if (url.pathname === '/api/jobs' && request.method === 'GET' && !refreshFromBrowser) {
      return reply(await read() || {jobs:[],sources:[],checked:null,duplicates:0});
    }
    const cron = url.pathname === '/api/cron';
    if (refreshFromBrowser || ((url.pathname === '/api/search' || cron) && request.method === 'POST')) {
      if (cron && (!env.JOBPILOT_CRON_SECRET || request.headers.get('authorization') !== 'Bearer '+env.JOBPILOT_CRON_SECRET)) return reply({error:'Geen toegang.'},401);
      if (!cron && request.headers.get('origin') && request.headers.get('origin') !== url.origin) return reply({error:'Geen toegang.'},403);
      const existing = await read();
      if (!cron && existing?.checked && Date.now()-Date.parse(existing.checked) < 20000) return reply({...existing,cached:true});
      const result = await refresh();
      return reply(result,result.error ? 503 : 200);
    }
    return reply({error:'Onbekend eindpunt.'},404);
  };
}

