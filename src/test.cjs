// Run after node src/build.cjs. Check the actual, pre-JavaScript HTML.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const base = 'https://wrzxnx.github.io/cafbeat/';
const tags = ['en','zh-Hans','zh-Hant','ja','ko','th'];
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const sitemap = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
const canonicals = new Map();
const titles = new Set();
const clean = text => text.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>');
for (const tag of tags) {
  const dir = tag === 'en' ? '' : tag+'/';
  const canonical = base+dir;
  const html = read(dir+'index.html');
  assert(html.includes('<html lang="'+tag+'">'));
  assert(html.includes('<link rel="canonical" href="'+canonical+'">'));
  assert(html.includes('property="og:url" content="'+canonical+'"'));
  assert(!html.includes('{{'));
  canonicals.set(tag,canonical);
  const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1])['@graph'];
  const [page,app,faq] = graph;
  assert.equal(page.name, clean(html.match(/<title>([^<]+)<\/title>/)[1]));
  titles.add(page.name);
  assert.equal(page.description, clean(html.match(/name="description" content="([^"]+)"/)[1]));
  assert.equal(app.description, clean(html.match(/<p data-i="intro">([^<]+)<\/p>/)[1]));
  assert.equal(page.inLanguage, tag);
  assert.equal(app.downloadUrl, html.match(/class="store" href="([^"]+)"/)[1]);
  assert.equal(faq.mainEntity.length, 9);
  const details = [...html.matchAll(/<details id="([^"]+)"><summary>([^<]+)<\/summary><p>([^<]+)<\/p>/g)];
  assert.deepEqual(faq.mainEntity.map(q=>[q['@id'],q.name,q.acceptedAnswer.text]),
    details.map(([,id,q,a])=>[canonical+'#'+id,clean(q),clean(a)]));
  const alternates = [...html.matchAll(/rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)];
  assert.equal(alternates.length, tags.length+1);
  const links = Object.fromEntries(alternates.map(([,language,href])=>[language,href]));
  assert.equal(links['x-default'],base);
  for(const l of tags) assert.equal(links[l],base+(l==='en'?'':l+'/'));
  for (const [,href,language] of html.matchAll(/<a href="([^"]+)" hreflang="([^"]+)"/g)) {
    assert.equal(new URL(href,canonical).href,links[language]);
  }
  for (const [,ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (ref.startsWith('#')) assert(html.includes('id="'+ref.slice(1)+'"'),ref);
    else if (!/^[a-z]+:/i.test(ref)) assert(fs.existsSync(path.join(root, dir, ref)),ref);
  }
  for (const [,view] of html.matchAll(/data-view="([^"]+)"/g)) {
    assert(fs.existsSync(path.join(root,'assets',tag,view+'.webp')),view);
  }
  for (const link of app.screenshot) assert(fs.existsSync(path.join(root,link.slice(base.length))),link);
  console.log(tag,'OK');
}
assert.equal(titles.size,tags.length);
assert.deepEqual([...canonicals.values()].sort(),sitemap.sort());
const redirect = read('index.html').match(/<script>([\s\S]+?)<\/script>/)[1];
for (const [input,expected] of [['zh-CN','zh-Hans'],['zh_TW','zh-Hant'],['zh-Hant','zh-Hant'],['ko','ko'],['ja','ja'],['th','th'],['en','en']]) {
  let target;
  const location = {href:base+'?lang='+input+'&ref=sample#faq-storage', replace: u=>{target=u.href}};
  vm.runInNewContext(redirect, {URL, location, navigator:{language:'ja'}});
  assert.equal(target,expected==='en'?undefined:canonicals.get(expected)+'?ref=sample#faq-storage');
}
console.log('Sitemap and legacy links OK');
