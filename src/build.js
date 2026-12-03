import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {assetTypes} from './types.js';

const assets = Object.fromEntries(await Promise.all(Object.entries(assetTypes).map(async ([name,type])=>[name,[type,await readFile('public/'+name,'utf8')]])));
try {
  const {jobs,sources,checked} = JSON.parse(await readFile('.jobpilot/public-catalog.json','utf8'));
  if (!Array.isArray(jobs) || !jobs.length || !Number.isFinite(Date.parse(checked))) {
    throw new Error('Ongeldige vacature-reserve.');
  }
  const snapshot = JSON.stringify({jobs,sources,checked,reserve:true});
  const [type,app] = assets['app.js'];
  assets['app.js'] = [type,app.replace('const bundledCatalog = null;',()=>`const bundledCatalog = ${snapshot};`)];
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const code = await Promise.all(['src/vacancies.js','src/api.js'].map(file=>readFile(file,'utf8')));
await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/index.js', code.join('\n').replace(/^import .*;$/gm,'') + '\nconst assets = '+JSON.stringify(assets)+';\n'+await readFile('src/worker.js','utf8'));

