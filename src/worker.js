let catalog;
export default {
  async fetch(request,env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const key = new Request(url.origin+'/__jobpilot_catalog');
      catalog ??= createApi({
        read:async()=> {
          if (env.JOBPILOT_DB) {
            const result = await env.JOBPILOT_DB.prepare('SELECT body FROM snapshots WHERE id=1').first();
            return result ? JSON.parse(result.body) : null;
          }
          return (await caches.default.match(key))?.json();
        },
        write:async value=> {
          if (env.JOBPILOT_DB) {
            await env.JOBPILOT_DB.prepare('INSERT INTO snapshots VALUES (1,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body').bind(JSON.stringify(value)).run();
            return;
          }
          await caches.default.put(key,Response.json(value,{headers:{'Cache-Control':'public, max-age=86400'}}));
        }
      });
      return catalog(request,env);
    }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!Object.hasOwn(assets,file)) return new Response('Pagina niet gevonden',{status:404});
    const [type,body] = assets[file];
    return new Response(body,{headers:{'Content-Type':type,'X-Content-Type-Options':'nosniff'}});
  }
};

