const boards = [
  {token:'adyen', employer:'Adyen', url:'https://careers.adyen.com/'},
  {token:'databricks', employer:'Databricks', url:'https://www.databricks.com/company/careers'},
  {token:'jysk', employer:'JYSK', url:'https://werkenbijjysk.nl/', provider:'SmartRecruiters'}
];
export const sourceDirectory = boards.map(({token,employer,url})=>({token,employer,url}));

const local = /netherlands|nederland|amsterdam|rotterdam|utrecht|ijsselstein|nieuwegein|den haag|the hague|eindhoven|hilversum|amersfoort|enschede|zwolle|groningen|breda|delft|leiden|haarlem|almere|tilburg|houten|woerden|arnhem|nijmegen|maastricht/i;
const entities = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
function decode(s) {
  return String(s ?? '').replace(/&(#x[a-f\d]+|#\d+|\w+);/gi,(all,entity)=>{
    if (entity[0] !== '#') return entities[entity.toLowerCase()] ?? all;
    const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2),16) : Number(entity.slice(1));
    return code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
  });
}
function plain(html) {
  return decode(decode(html).replace(/<(?:br\s*\/?|\/(?:p|li|div|h[1-6]))>/gi,'\n').replace(/<[^>]*>/g,' ')).replace(/[^\S\n]+/g,' ').replace(/\n\s*\n/g,'\n\n').trim().slice(0,20000);
}

export function normalize(raw, board, now) {
  const location = raw.location?.name?.trim();
  if (!location || !local.test(location) || !raw.title || !raw.id || typeof raw.absolute_url !== 'string') return null;
  try { if (new URL(raw.absolute_url).protocol !== 'https:') return null; } catch { return null; }
  const description = plain(raw.content);
  const payRanges = [...description.matchAll(/[€]\s*(\d{1,3}(?:[,.]\d{1,2})?)\s*(?:[-–]\s*€?\s*(\d{1,3}(?:[,.]\d{1,2})?)\s*)?(?:per uur\b|per hour\b|\/uur\b)/gi)];
  const hours = [...description.matchAll(/\b(\d{1,2})\s*(?:[-–]\s*(\d{1,2})\s*)?(?:uur per week|hours per week)\b/gi)];
  const salary = payRanges.length === 1 ? payRanges[0] : null;
  const range = hours.length === 1 && +hours[0][1] > 0 && +(hours[0][2] || hours[0][1]) <= 60 ? hours[0] : null;
  return {id:board.token+':'+raw.id, title:raw.title.trim(), company:board.employer, location, description,
    url:raw.absolute_url, source:(board.provider || 'Greenhouse')+' · '+board.employer, token:board.token, checked:now,
    published:raw.first_published || null, updated:raw.updated_at || null,
    hourly:salary ? Number(salary[1].replace(',','.')) : null,
    hourlyMax:salary ? Number((salary[2] || salary[1]).replace(',','.')) : null,
    hoursMin:range ? +range[1] : null, hoursMax:range ? +(range[2] || range[1]) : null,
    sector:raw.departments?.[0]?.name || '', employment:'', logo:null};
}

async function getJson(fetcher,url) {
  const response = await fetcher(url,{signal:AbortSignal.timeout(8500)});
  if (!response.ok) throw new Error('HTTP '+response.status);
  return response.json();
}

async function smartJobs(fetcher,board,now) {
  const root='https://api.smartrecruiters.com/v1/companies/JYSK/postings';
  const page = offset=>getJson(fetcher,root+'?country=nl&limit=100&offset='+offset);
  const initial=await page(0);
  if(!Array.isArray(initial.content)) throw new Error('Ongeldig bronformaat');
  const total=Math.min(500,Number(initial.totalFound)||0);
  const remaining=await Promise.all(Array.from({length:Math.max(0,Math.ceil(total/100)-1)},(_,i)=>page((i+1)*100)));
  const nearby=[initial,...remaining].flatMap(result=>result.content).filter(raw=>{
    const lat=+raw.location?.latitude, lon=+raw.location?.longitude;
    return raw.location?.country==='nl' && /^\d+$/.test(raw.id) && lat>=51.76 && lat<=52.29 && lon>=4.66 && lon<=5.42;
  });
  const postings=await Promise.all(nearby.slice(0,32).map(raw=>getJson(fetcher,root+'/'+raw.id)));
  return postings.map((raw,i)=>normalize({
    id:raw.id, title:raw.name, location:{name:raw.location.city+', Nederland'}, absolute_url:raw.postingUrl,
    first_published:raw.releasedDate, departments:[{name:nearby[i].function?.label}],
    content:Object.values(raw.jobAd?.sections||{}).map(section=>section.text).join('\n')
  },board,now)).filter(Boolean);
}

export async function collect({fetcher=fetch, tokens=boards.map(x=>x.token), now=new Date().toISOString()}={}) {
  const selected = boards.filter(board=>tokens.includes(board.token));
  const results = await Promise.all(selected.map(async board=>{
    try {
      const url = 'https://boards-api.greenhouse.io/v1/boards/'+board.token+'/jobs?content=true';
      const jobs = board.provider ? await smartJobs(fetcher,board,now) : (await getJson(fetcher,url)).jobs.map(raw=>normalize(raw,board,now)).filter(Boolean);
      return {token:board.token, employer:board.employer, ok:true, jobs};
    } catch (error) { return {token:board.token, employer:board.employer, ok:false, error:error.message}; }
  }));
  const valid = results.flatMap(result=>result.jobs || []);
  const unique = new Map(valid.map(job=>[[job.company, job.title, job.location].map(x=>x.toLowerCase()).join('|'),job]));
  return {jobs:[...unique.values()], sources:results.map(({jobs,...result})=>({...result,count:jobs?.length ?? 0})), duplicates:valid.length-unique.size, checked:now};
}

