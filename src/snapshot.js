import {mkdir, writeFile} from 'node:fs/promises';
import {collect} from './vacancies.js';

const catalog = await collect();
if (!catalog.jobs.length) throw new Error('Geen openbare vacatures opgehaald. De vorige reserve blijft beschikbaar.');
// The reserve needs listing metadata and source links. Full descriptions arrive with live results.
catalog.jobs = catalog.jobs.map(({description, ...job})=>({...job, description:''}));
await mkdir('.jobpilot',{recursive:true});
await writeFile('.jobpilot/public-catalog.json',JSON.stringify(catalog));
console.log(catalog.jobs.length+' vacatures opgehaald voor de reserve op '+catalog.checked);
