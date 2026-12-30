// node src/test.cjs   •   Node 18+, no dependencies or external requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
const preview = require('./preview.cjs');
const resolveStore = require('./store.cjs');
const {siteOrigin,basePath,store,languages,guideLanguages} = require('./config.json');
const base=siteOrigin+basePath;
const root=path.resolve(__dirname,'..');
const ids=Object.values(store.products).map(p=>p.expectedID);
assert.equal(new Set(ids).size,ids.length,'Custom product page IDs must be distinct');
const tags=Object.keys(languages);
const topics=['scan-coffee-label','import-coffee-photos','coffee-melody','caffeine-at-bedtime','coffee-widget'];
const address=(l,t='home')=>base+languages[l].path+(t==='home'?'':t==='story'?'story/':'guides/'+t+'/');
const read = file=>fs.readFileSync(path.join(root,file),'utf8');
const decode = s=>s.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>');
const all = (s,regex)=>[...s.matchAll(regex)].map(m=>decode(m[1]));
const only = (s,regex)=>{const list=all(s,regex);assert.equal(list.length,1,regex.source);return list[0]};
const resources=new Set();
function exact(file) {
  if(resources.has(file)) return;
  let dir=root;
  for (const part of file.split('/')) {
    assert(fs.readdirSync(dir).includes(part),'Missing or case mismatch: '+file);
    dir=path.join(dir,part);
  }
  assert(fs.statSync(dir).size>0,file);
  resources.add(file);
}
function local(href,origin){
  const u=new URL(href,origin);
  if(!u.href.startsWith(base)){
    assert(/^https:\/\/(apps\.apple\.com\/|support\.apple\.com\/|wrzxnx\.github\.io\/cafbeat-(terms|privacy)\/)|^mailto:wrzxnx@gmail.com$/.test(u.href),href);
    return;
  }
  assert(!/[?&](ppid|pt|ct|mt)=/.test(u.search));
  const file=u.pathname.slice(basePath.length)+(u.pathname.endsWith('/')?'index.html':'');
  exact(file);
  if(u.hash)assert(read(file).includes('id="'+u.hash.slice(1)+'"'),origin+' → '+href);
}

execFileSync(process.execPath,[path.join(__dirname,'build.cjs'),'--check'],{stdio:'inherit'});
const xml=read('sitemap.xml');
const map=all(xml,/<loc>([^<]+)<\/loc>/g);
const expected=[],titles=new Set(),descriptions=new Set();
let buttons=0;
for(const lang of tags) for(const topic of ['home',...(guideLanguages.includes(lang)?[...topics,'story']:[])]){
  const home=topic==='home',story=topic==='story',canonical=address(lang,topic);
  expected.push(canonical);
  const html=read(canonical.slice(base.length)+'index.html');
  assert(html.includes('<html lang="'+lang+'">'));
  assert(!/noindex|localhost|127\.0\.0\.1|{{|(?:src|href)=""|autoplay|[?&]pt=0000/i.test(html));
  const ids=all(html,/ id="([^"]+)"/g);assert.equal(new Set(ids).size,ids.length,canonical);
  assert.equal(all(html,/<(h1)\b/g).length,1);
  const brand=lang.startsWith('zh')?'咖律':'CafBeat';
  assert.deepEqual(all(html,/<a class="brand"[^>]*><img[^>]*>([^<]+)<\/a>/g),[brand,brand]);
  assert.equal(only(html,/property="og:site_name" content="([^"]+)"/g),brand);
  if (lang.startsWith('zh')) assert(!html.split('<body')[1].includes('CafBeat'));
  assert.equal(html.includes('class="record-control"'),home);
  assert.equal(html.includes('id="record-prompt"'),home);
  if (home) {
    assert(html.includes('class="record-control" type="button" data-play'));
    assert(html.includes('id="audio" src=') && !html.includes(' loop'));
  }
  const title=only(html,/<title>([^<]+)<\/title>/g),desc=only(html,/name="description" content="([^"]+)"/g);
  titles.add(title);descriptions.add(desc);
  assert.equal(only(html,/rel="canonical" href="([^"]+)"/g),canonical);
  for(const [key,value] of Object.entries({title,description:desc,url:canonical,locale:languages[lang].locale})){
    assert.equal(only(html,new RegExp('property="og:'+key+'" content="([^"]+)"','g')),value);
  }
  local(only(html,/property="og:image" content="([^"]+)"/g),canonical);
  const alternates=[...html.matchAll(/rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)];
  const versions=home?tags:guideLanguages;
  assert.equal(alternates.length,versions.length+1);
  assert.deepEqual(Object.fromEntries(alternates.map(([,l,url])=>[l,url])),
    Object.fromEntries([...versions,'x-default'].map(l=>[l,address(l==='x-default'?'en':l,topic)])));
  const links=[...html.matchAll(/<a href="([^"]+)" hreflang="([^"]+)" lang="[^"]+"([^>]*)>/g)];
  assert.equal(links.length,tags.length*2);
  for(const [,href,l,attrs] of links){
    const u=new URL(href,canonical);const target=versions.includes(l)?topic:'home';
    assert.equal(u.origin+u.pathname,address(l,target));
    assert.equal(attrs.includes('data-home'),!versions.includes(l));
  }
  for (const ref of all(html,/(?:src|href)="([^"]+)"/g)) local(ref,canonical);
  for (const image of html.matchAll(/<img\b[^>]*>/g)) {
    assert(image[0].includes(' alt="')&&image[0].includes(' src="'),image[0]);
  }
  for(const key of ['privacy','terms','contact'])assert(html.includes('data-i="'+key+'"'));
  for(const view of all(html,/data-view="([^"]+)"/g))exact('assets/'+lang+'/'+view+'.webp');
  const downloads=all(html,/<a class="(?:download|store)" href="([^"]+)"/g);
  assert.equal(downloads.length,home?3:2);
  const resolved=resolveStore(store,topic);
  const product=store.products[store.targets[topic]];
  for(const link of downloads){
    assert.equal(link,resolved.href);
    const url=new URL(link);
    if(product?.verifiedURL){
      assert.equal(resolved.target,store.targets[topic],canonical);
      assert.equal(url.pathname,new URL(product.verifiedURL).pathname);
      assert.deepEqual(url.searchParams.getAll('ppid'),[product.expectedID]);
    } else assert(!url.searchParams.has('ppid'),canonical);
    if(store.campaignURL){
      assert(resolved.campaign, 'Campaign was rejected for '+canonical);
      const params=url.searchParams;
      assert.deepEqual(params.getAll('pt'),[store.providerToken]);
      assert.deepEqual(params.getAll('ct'),[store.campaignToken]);
      if(resolved.target==='default')assert.equal(link,store.campaignURL);
    }
  }
  buttons+=downloads.length;
  const graph=JSON.parse(only(html,/<script type="application\/ld\+json">(.+?)<\/script>/g))['@graph'];
  const [page]=graph;assert.equal(page.url,canonical);assert.equal(page.name,title);assert.equal(page.description,desc);
  assert.equal(page.inLanguage,lang);assert.equal(page.about['@id'],base+'#app');
  if(home){
    const [,site,app,faq]=graph;
    assert.equal(site['@type'],'WebSite');assert.equal(app.downloadUrl,store.defaultURL);
    assert.equal(site.name,brand);
    assert.equal(app.name,brand);
    assert.equal(app.alternateName,brand==='咖律'?'CafBeat':'咖律');
    assert.equal(app['@id'],base+'#app');assert.equal(app.operatingSystem,'iOS 18+');
    assert.equal(app.description,only(html,/<p data-i="intro">([^<]+)<\/p>/g));
    for (const link of [app.image,...app.screenshot])local(link,canonical);
    const details=[...html.matchAll(/<details id="(faq-[^"]+)"><summary>([^<]+)<\/summary><p>([^<]+)<\/p>/g)];
    assert.equal(details.length,12);
    assert.deepEqual(faq.mainEntity.map(q=>[q['@id'],q.name,q.acceptedAnswer.text]),
      details.map(([,id,q,a])=>[canonical+'#'+id,decode(q),decode(a)]));
    const features=html.split('id="features"')[1].split('id="support"')[0];
    const targetLang=guideLanguages.includes(lang)?lang:'en';
    for(const t of topics)assert(features.includes('guides/'+t+'/'));
    const faqHref=only(html.split('id="faq-batch"')[1].split('</details>')[0],/href="([^"]+)"/g);
    assert.equal(new URL(faqHref,canonical).href,address(targetLang,topics[1]));
    assert(features.includes('/import-coffee-photos/#monthly-journal'));
    assert.equal(features.includes('class="wrap story-link"'),guideLanguages.includes(lang));
    assert(html.indexOf('id="support"')<html.indexOf('class="wrap closing"')&&html.indexOf('class="wrap closing"')<html.indexOf('<footer'));
    assert.equal(all(html,/data-view="([^"]+)"/g).length,10);
  } else {
    assert.equal(graph.length,2);
    const crumbs=graph[1].itemListElement;
    assert.deepEqual(crumbs.map(c=>c.item),[address(lang),canonical]);
    for(const crumb of crumbs)assert(html.split('class="crumb"')[1].split('</div>')[0].includes(crumb.name));
    assert(!html.includes('class="faq"'));
    if(story){
      const listen=only(html,/class="story-listen" href="([^"]+)"/g);
      assert.equal(new URL(listen,canonical).href,address(lang)+(lang==='en'?'?lang=en':'')+'#listen');
      assert.equal(all(html,/<(p)>/g).length,5);
      assert(!html.includes('<audio'));
    }else{
      const steps=all(html,/<(li)(?: id="[^"]+")?>/g).length;assert(steps>=3&&steps<=5);
      assert(html.includes('<figcaption>')&&html.includes('Pro'));
      assert.equal(all(html.split('class="wrap next"')[1].split('</section>')[0],/href="([^"]+)"/g).length,2);
      if(topic===topics[1]) assert(html.includes('id="monthly-journal"')&&html.includes('id="monthly"'));
    }
  }
}
assert.equal(expected.length,24);assert.equal(buttons,54);
assert.equal(titles.size,24);assert.equal(descriptions.size,24);
assert.deepEqual(map.sort(),expected.sort());
assert(!xml.includes('<lastmod>'));
for(const name of ['musicBox','guitar','piano','month'])exact('assets/audio/'+name+'.wav');
for(const name of all(read('assets/site.js'),/\['\d\d:\d\d','([^']+)',/g))exact('assets/cups/'+name+'.png');
assert(!/fetch\(|sendBeacon|XMLHttpRequest|localStorage|document\.cookie/.test(read('assets/site.js')));
console.log('Static HTML, routes, translations, fragments, artwork, FAQs and schema OK · '+buttons+' buttons');

const redirect=read('index.html').match(/<script>([\s\S]+?)<\/script>/)[1];
for(const [param,to] of [['zh-CN','zh-Hans'],['zh-Hans','zh-Hans'],['zh_TW','zh-Hant'],['zh-hk','zh-Hant'],
  ['ko-KR','ko'],['ko','ko'],['th','th'],['ja-JP','ja'],['en'],['en-US'],['toString'],['__proto__'],
  ['ko&lang=th'],['https://example.invalid'],['zh-evil'],['']]){
  const hits=[];
  const location={href:base+'?'+(param?'lang='+param+'&':'')+'utm_source=test#listen',replace:u=>hits.push(u.href)};
  vm.runInNewContext(redirect,{URL,location,navigator:{language:'zh-CN'}});
  assert.deepEqual(hits,to?[address(to)+'?utm_source=test#listen']:[]);
}
console.log('Legacy language aliases, invalid inputs and clean English path OK');

// Fixtures exist only in memory. They cannot influence generated HTML or CSV.
const test=structuredClone(store);
for(const p of Object.values(test.products))p.verifiedURL=null;
test.campaignURL=null;
assert.deepEqual(test.targets,{home:'default',story:'default',[topics[0]]:'Scan',[topics[1]]:'Scan',
  [topics[2]]:'default',[topics[3]]:'Caffeine',[topics[4]]:'Widgets'});
const dest=topic=>resolveStore(test,topic);
const plain=test.defaultURL;
for(const t of Object.keys(test.targets))assert.equal(dest(t).href,plain);
const {Scan,Caffeine,Widgets}=test.products;
test.providerToken='1';
test.campaignToken='Test_Site';
const promo=plain.replace('/app/','/app/apple-store/')+'?pt=1&ct=Test_Site&mt=8';
test.campaignURL=promo;
for(const t of Object.keys(test.targets)) assert.equal(dest(t).href,promo);
test.campaignURL=null;
const product=p=>plain+'?ppid='+p.expectedID+'&l=en';
Scan.verifiedURL=product(Scan);
for(const t of topics.slice(0,2))assert.equal(dest(t).href,Scan.verifiedURL);
Widgets.verifiedURL=product(Widgets);
Caffeine.verifiedURL=product(Caffeine);
test.campaignURL=promo;
for(const t of [topics[0],topics[1],topics[3],topics[4]]){
  const out=dest(t),p=new URL(out.href).searchParams;
  assert(out.campaign&&!out.fallback);
  for(const k of ['ppid','pt','ct','mt','l'])assert.equal(p.getAll(k).length,1);
  assert.equal(p.get('ppid'),test.products[test.targets[t]].expectedID);
  assert.equal(out.href.split('?').length,2);
}
const correct=product(Caffeine);
for(const bad of [product(Scan),plain,correct.replace('https:','http:'),correct.replace('apps.apple.com','example.invalid'),
  correct.replace('6826456574','68264565740'),correct+'&ppid='+Caffeine.expectedID,correct+'?ct=wrong',correct+'&l=fr',
  correct+'&ct=other',correct.replace('/app/','/user/app/'),correct.replace('apps.apple.com','apps.apple.com@other.invalid')]){
  Caffeine.verifiedURL=bad;
  const out=dest(topics[3]);assert(out.fallback && out.warnings.length);assert.equal(out.href,promo);
  assert.equal(dest(topics[4]).target,'Widgets');
}
for(const bad of [promo+'&ct=wrong',promo+'&pt=2',promo+'&ppid='+Scan.expectedID,promo.replace('pt=1','pt='),
  promo.replace('6826456574','10000'),promo.replace('Test_Site','Other'),promo.replace('mt=8','mt=x'),promo+'?a=b',
  promo.replace('pt=1','pt=2'),promo+'&other=1',promo.replace('&ct=Test_Site','')]){
  test.campaignURL=bad;
  const out=dest(topics[0]);assert(!out.campaign && out.warnings.length);assert.equal(out.href,Scan.verifiedURL);
}
test.campaignURL=promo.replace('&mt=8','');
assert(!new URL(dest(topics[4]).href).searchParams.has('mt'));
assert.equal(resolveStore({...test,campaignURL:null},'story').href,plain);
Widgets.verifiedURL=product(Widgets)+'&mt=8';
test.campaignURL=promo.replace('mt=8','mt=9');
assert.equal(dest(topics[4]).href,Widgets.verifiedURL);
assert.equal(dest(topics[4]).campaign,false);
test.campaignURL=promo;
assert.equal(new URL(dest(topics[4]).href).searchParams.getAll('mt').length,1);
console.log('Store routing, absent links, malformed IDs, isolated fallback and campaign merge OK');

async function verifyHTTP(){
  const server=preview();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const localBase='http://127.0.0.1:'+server.address().port+basePath;
  try{
    for (const href of map){
      const dir=href.slice(base.length);
      const res=await fetch(localBase+dir,{redirect:'error'});
      assert.equal(res.status,200);
      assert.equal(await res.text(),read(dir+'index.html'));
    }
    for (const file of resources)assert.equal((await fetch(localBase+file,{method:'HEAD',redirect:'error'})).status,200,file);
    assert.equal((await fetch(localBase+'assets/audio/piano.wav',{headers:{Range:'bytes=0-4'}})).status,206);
    for(const missing of ['src/config.json','zh-hans/','ja/story/'])assert.equal((await fetch(localBase+missing)).status,404);
    console.log('Loopback '+basePath+' · '+map.length+' initial responses · '+resources.size+' exact-case files OK');
  } finally {server.close();server.closeAllConnections();}
}
verifyHTTP().catch(error=>{console.error(error);process.exitCode=1});
