export const defaultProfile = {
  city: 'IJsselstein', distance: 20, travel: '', minimum: 15, hoursMin: 8, hoursMax: 16,
  education: 'HBO Bedrijfskunde · propedeuse behaald', experience: '',
  skills: 'Nederlands, Engels, rijbewijs B', interests: 'finance, administratie, bedrijfskunde, marketing, management, klantenservice, commercieel',
  days: '', flexibility: '', transport: 'Fiets', remote: '', benefits: '', weights: [30, 25, 25, 15, 5]
};

export const cities = {
  ijsselstein:[52.020,5.043], utrecht:[52.0907,5.1214], nieuwegein:[52.028,5.080],
  houten:[52.034,5.169], vianen:[51.992,5.092], woerden:[52.085,4.891],
  zeist:[52.090,5.233], amsterdam:[52.370,4.895], rotterdam:[51.922,4.480],
  'den haag':[52.070,4.300], eindhoven:[51.441,5.469], almere:[52.350,5.264],
  amersfoort:[52.156,5.388], hilversum:[52.229,5.167], 'den bosch':[51.697,5.303]
};

export function position(location) {
  const town = String(location || '').split(',')[0].trim().toLowerCase();
  return cities[town] || null;
}

export function distance(first, second) {
  if (!first || !second) return null;
  const rad = n => n * Math.PI / 180;
  const [lat, lon] = first.map(rad);
  const [lat2, lon2] = second.map(rad);
  const a = Math.sin((lat2-lat)/2)**2 + Math.cos(lat)*Math.cos(lat2)*Math.sin((lon2-lon)/2)**2;
  return Math.round(6371 * 2 * Math.asin(Math.sqrt(a)) * 10) / 10;
}

export const split = value => String(value || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
const within = (value, min, max) => value >= min && value <= max;

export function assess(job, profile) {
  const km = distance(position(profile.city), position(job.location));
  const interests = split(profile.interests);
  const terms = split([profile.interests,profile.skills,profile.education].filter(Boolean).join(','));
  const subject = [job.title, job.sector, job.description].join(' ').toLowerCase();
  const related = terms.filter(word => subject.includes(word));
  const desired = split(profile.benefits);
  const perks = desired.filter(word => subject.includes(word));
  const range = job.hoursMin == null ? null : [job.hoursMin, job.hoursMax ?? job.hoursMin];
  const hoursPass = range && range[0] <= +profile.hoursMax && range[1] >= +profile.hoursMin;
  const hoursKnown = range && (range[0] === range[1] || job.hoursFlexible || (within(range[0], +profile.hoursMin, +profile.hoursMax) && within(range[1], +profile.hoursMin, +profile.hoursMax)));
  const pay = job.hourly == null ? null : !+profile.minimum || job.hourly >= +profile.minimum;
  const hours = !range || (hoursPass && !hoursKnown) ? null : Boolean(hoursPass);
  const place = !+profile.distance ? true : km == null ? null : km <= +profile.distance;
  const travel = +profile.travel ? null : true;
  const hard = [pay, hours, place, travel];
  const values = [pay, hours, terms.length ? Math.min(1, related.length / Math.min(3, terms.length)) : null, place === false ? false : travel === null ? null : place, desired.length ? (perks.length ? perks.length / desired.length : null) : null];
  const labels = ['Salaris','Werkuren','Aansluiting op profiel','Afstand en reistijd','Arbeidsvoorwaarden'];
  const weights = profile.weights.map(Number);
  const total = weights.reduce((sum,n) => sum+n, 0) || 100;
  const score = Math.round(values.reduce((sum,n,i) => sum + (n ?? 0)*weights[i], 0) / total * 100);
  const status = hard.includes(false) ? 'Geen match' : hard.includes(null) ? 'Mogelijke match' : 'Bevestigde match';
  const missing = [pay === null && 'uurloon', hours === null && 'werkuren', place === null && 'afstand', travel === null && 'reistijd'].filter(Boolean);
  return {km, score, status, missing, related, perks, career: interests.length ? Math.min(100, Math.round(100 * interests.filter(word=>subject.includes(word)).length / Math.min(interests.length, 3))) : null,
    factors: labels.map((label,i)=>({label, weight:weights[i], value:values[i]}))};
}

export function salary({hourly,hours,days=0,travel=0,holiday=0,travelPay=0,extra=0}) {
  const week = hourly * hours, month = week * 52 / 12, year = week * 52;
  const vacation = year * holiday / 100;
  const total = year + vacation + travelPay + extra;
  return {week,month,year,vacation,total,effective:hrsEffective(total,hours,days,travel)};
}
function hrsEffective(total,hours,days,travel) {
  const elapsed = (hours + days * travel * 2 / 60) * 52;
  return elapsed > 0 ? total / elapsed : null;
}

export function parsePilot(text) {
  const value = text.toLowerCase();
  const query = value.match(/financ\w*/)?'financ':value.match(/administr\w*/)?'administr':value.includes('marketing')?'marketing':value.match(/klantenservice|customer support/)?'klantenservice':'';
  const amount = value.match(/(?:€\s*|minimaal\s+)(\d+(?:[,.]\d+)?)\s*(?:euro)?\s*(?:per uur|\/uur|p\/u)/);
  const travel = value.match(/(\d+)\s*minuten?/);
  const days = value.match(/maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag/g) || [];
  return {query, minimum:amount ? Number(amount[1].replace(',','.')) : '', sort:value.includes('carrière')?'career':value.match(/meest|hoogst|bestbetaald/)?'pay':'score', unsupported:[travel && 'reistijd',days.length && 'werkdagen',value.match(/diploma/) && 'diploma-eisen',value.match(/toeslag/) && 'toeslagen'].filter(Boolean)};
}

