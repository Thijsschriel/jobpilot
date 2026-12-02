import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {assetTypes} from './types.js';

const assets = Object.fromEntries(await Promise.all(Object.entries(assetTypes).map(async ([name,type])=>[name,[type,await readFile('public/'+name,'utf8')]])));
const code = await Promise.all(['src/vacancies.js','src/api.js'].map(file=>readFile(file,'utf8')));
await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/index.js', code.join('\n').replace(/^import .*;$/gm,'') + '\nconst assets = '+JSON.stringify(assets)+';\n'+await readFile('src/worker.js','utf8'));

