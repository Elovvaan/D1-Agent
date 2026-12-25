// Read-only staging boundary. Never point a tunnel directly at Operations.
import {createServer, request} from 'node:http';

const pages = new Set('/ /about /schools /search /discover /sports /events /locked-in /games /contact /support /terms /privacy /manifest.webmanifest /sw.js'.split(' '));
function allowed(path) {
  if (path.includes('..')) return false;
  return /^\/brand\/(?:[\w.-]|%20)+\.png$/.test(path) || pages.has(path) || /^\/(schools|games)\/[\w-]+(\/[\w-]+)*$/.test(path)
    || /^\/(brand|_next\/static)\/[\w./@-]+$/.test(path);
}

createServer((req, res) => {
  const path = req.url.split('?')[0];
  if (!['GET','HEAD'].includes(req.method) || !allowed(path)) {
    res.writeHead(404).end();
    return;
  }
  // Never forward client cookies, routing overrides, or server action headers.
  const upstream = request({
    host:'127.0.0.1', port:Number(process.env.OPERATIONS_PORT || 3000),
    method:req.method, path:req.url, timeout:30000
  }, response => {
    const headers = {'cache-control':'no-store','x-robots-tag':'noindex', 'x-content-type-options':'nosniff'};
    for (const key of ['content-type','content-encoding','content-length','vary']) {
      if (response.headers[key]) headers[key] = response.headers[key];
    }
    res.writeHead(response.statusCode,headers);
    response.pipe(res);
  });
  upstream.on('timeout',()=>upstream.destroy());
  upstream.on('error',()=>res.writeHead(502).end());
  upstream.end();
}).listen(8787,'127.0.0.1');
