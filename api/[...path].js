import {createApi} from '../src/api.js';

let snapshot;
const api = createApi({read:()=>snapshot,write:value=>{snapshot=value;}});

export default async function handler(req,res) {
  const host=process.env.VERCEL_URL;
  // The host header is the original Vercel deployment or custom domain.
  const url=new URL(req.url,'https://'+(req.headers.host || host || 'localhost'));
  try {
    const response=await api(new Request(url,{method:req.method,headers:req.headers}),process.env);
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error('Vacature-API mislukt:',error.message);
    res.status(503).json({error:'De vacatureserver is tijdelijk niet bereikbaar.'});
  }
}
