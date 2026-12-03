import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {createApi} from './api.js';
import {assetTypes} from './types.js';

mkdirSync('.jobpilot',{recursive:true});
const db = new DatabaseSync('.jobpilot/catalog.sqlite');
db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS snapshots (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL)');
const select = db.prepare('SELECT body FROM snapshots WHERE id=1');
const save = db.prepare('INSERT INTO snapshots VALUES (1,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body');
const api = createApi({read:()=>JSON.parse(select.get()?.body || 'null'),write:data=>save.run(JSON.stringify(data))});

const port = Number(process.env.PORT || 3000);
createServer(async (req,res)=>{
  try {
    const authority = req.headers.host || 'localhost:'+port;
    const url = new URL(req.url,'http://'+authority);
    if (url.pathname.startsWith('/api/')) {
      const response = await api(new Request(url,{method:req.method,headers:req.headers}),process.env);
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!Object.hasOwn(assetTypes,file)) { res.writeHead(404).end(); return; }
    const body = await readFile(new URL('../public/'+file,import.meta.url));
    res.writeHead(200,{'Content-Type':assetTypes[file],'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}).end(body);
  } catch (error) {
    console.error(error.message);
    res.writeHead(500).end('Er ging iets mis.');
  }
}).listen(port,'127.0.0.1',()=>console.log('JobPilot draait op http://127.0.0.1:'+port));

