let recentSnapshot;

function workerCatalog(origin, env) {
  const cacheKey = origin+'/__jobpilot_catalog';
  return createApi({
    async read() {
      try {
        if (env.JOBPILOT_DB) {
          const result = await env.JOBPILOT_DB.prepare('SELECT body FROM snapshots WHERE id=1').first();
          return result ? JSON.parse(result.body) : recentSnapshot;
        }
        const cached = await globalThis.caches?.default?.match(new Request(cacheKey));
        if (cached) {
          const data = await cached.json();
          if (!recentSnapshot || data.checked > recentSnapshot.checked) recentSnapshot = data;
        }
      } catch (error) {
        console.warn('Vacatureopslag lezen mislukt:', error.message);
      }
      return recentSnapshot;
    },
    async write(value) {
      recentSnapshot = value;
      try {
        if (env.JOBPILOT_DB) {
          await env.JOBPILOT_DB.prepare('INSERT INTO snapshots VALUES (1,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body').bind(JSON.stringify(value)).run();
        } else {
          await globalThis.caches?.default?.put(new Request(cacheKey),Response.json(value,{headers:{'Cache-Control':'public, max-age=86400'}}));
        }
      } catch (error) {
        console.warn('Vacatureopslag schrijven mislukt:', error.message);
      }
    }
  });
}

export default {
  async fetch(request,env={}) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await workerCatalog(url.origin,env)(request,env);
      } catch (error) {
        console.error('Vacature-API mislukt:',error.message);
        return Response.json({error:'De vacatureserver is tijdelijk niet bereikbaar.'},{status:503,headers:{'Cache-Control':'no-store'}});
      }
    }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!Object.hasOwn(assets,file)) return new Response('Pagina niet gevonden',{status:404});
    const [type,body] = assets[file];
    return new Response(body,{headers:{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}});
  }
};

