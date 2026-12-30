// Local, loopback-only preview. Keep build sources and reports outside the public surface.
const {createServer} = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {basePath,siteOrigin} = require('./config.json');
const site = path.join(__dirname,'..');
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.xml':'application/xml','.png':'image/png',
  '.webp':'image/webp','.jpg':'image/jpeg','.wav':'audio/wav'};
function preview(){
  const files = new Map();
  function add(file) {
    const name=path.join(site,file);
    files.set(basePath+file,name);
    if (file.endsWith('index.html')) files.set(basePath+file.slice(0,-10),name);
  }
  function assets(dir) {
    for (const e of fs.readdirSync(path.join(site,dir),{withFileTypes:true})) {
      const file=dir+'/'+e.name;
      if(e.isDirectory()) assets(file);
      if(e.isFile() && types[path.extname(e.name)] && file!=='assets/languages.js') add(file);
    }
  }
  assets('assets');
  add('sitemap.xml');
  const xml=fs.readFileSync(path.join(site,'sitemap.xml'),'utf8');
  for(const [,href] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) add(href.slice((siteOrigin+basePath).length)+'index.html');
  return createServer((req,res)=>{
    const key=req.url.split('?')[0];
    if (files.has(key+'/')) return res.writeHead(301,{Location:key+'/'}).end();
    const file=files.get(key);
    if (!file || !fs.existsSync(file)) return res.writeHead(404).end('Not found');
    const size=fs.statSync(file).size;
    const headers={'Content-Type':types[path.extname(file)],'Cache-Control':'no-store','Accept-Ranges':'bytes'};
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
    const start=range?Number(range[1]):0, end=range?.[2]?Math.min(Number(range[2]),size-1):size-1;
    if(start>end) return res.writeHead(416,{'Content-Range':'bytes */'+size}).end();
    if(range) headers['Content-Range']=`bytes ${start}-${end}/${size}`;
    headers['Content-Length']=end-start+1;
    res.writeHead(range?206:200,headers);
    if(req.method==='HEAD') return res.end();
    fs.createReadStream(file,{start,end}).pipe(res);
  });
}
module.exports=preview;
if (require.main === module) {
  const port = Number(process.argv[2]||4182);
  preview().listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+basePath));
}
