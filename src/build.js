import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {assetTypes} from './types.js';
import {renderPublishedVacancies} from './published-vacancies.js';

const assets = Object.fromEntries(await Promise.all(Object.entries(assetTypes).map(async ([name,type])=>[name,[type,await readFile('public/'+name,'utf8')]])));
try {
  const {jobs,sources,checked} = JSON.parse(await readFile('.jobpilot/public-catalog.json','utf8'));
  if (!Array.isArray(jobs) || !jobs.length || !Number.isFinite(Date.parse(checked))) {
    throw new Error('Ongeldige vacature-reserve.');
  }
  const snapshot = JSON.stringify({jobs,sources,checked,reserve:true});
  const [type,app] = assets['app.js'];
  assets['app.js'] = [type,app.replace('const bundledCatalog = null;',()=>`const bundledCatalog = ${snapshot};`)];
  const [htmlType,html] = assets['index.html'];
  const vacancies = renderPublishedVacancies({jobs,checked});
  const content = '<main id="content" tabindex="-1"></main>';
  assets['index.html'] = [htmlType,html.replace(content,()=>'<main id="content" tabindex="-1"><p><a class="btn" href="/vacatures">Bekijk vacatures direct</a></p></main>')];
  assets.vacatures = [htmlType,html
    .replace(/<script type="module"[^>]*><\/script>/,'')
    .replace(/<div class="shell">/,'<div>')
    .replace(content,()=>'<main id="content" tabindex="-1">'+vacancies+'</main>')];
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const code = await Promise.all(['src/vacancies.js','src/api.js'].map(file=>readFile(file,'utf8')));
if (process.argv.includes('--vercel')) {
  if (!assets.vacatures) throw new Error('Geen vacatureoverzicht. Haal eerst vacatures op met node src/snapshot.js.');
  await mkdir('dist/vercel',{recursive:true});
  await Promise.all(Object.entries(assets).map(([name,[,body]])=>
    writeFile('dist/vercel/'+(name==='vacatures'?'vacatures.html':name),body)));
}
await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/index.js', code.join('\n').replace(/^import .*;$/gm,'') + '\nconst assets = '+JSON.stringify(assets)+';\n'+await readFile('src/worker.js','utf8'));

