// Run with "node src/build.cjs". No packages or build step on GitHub Pages.
const fs = require('node:fs');
const path = require('node:path');
const pages = require('../assets/languages.js');
const base = 'https://wrzxnx.github.io/cafbeat/';
const storeURL = 'https://apps.apple.com/app/id6826456574';
const labels = {
  'zh-Hans': '简体中文', 'zh-Hant': '繁體中文', en: 'English',
  ja: '日本語', ko: '한국어', th: 'ภาษาไทย'
};
const locales = {en:'en_US', 'zh-Hans':'zh_CN', 'zh-Hant':'zh_TW', ja:'ja_JP', ko:'ko_KR', th:'th_TH'};
const languages = Object.keys(labels);
const directory = lang => lang === 'en' ? '' : lang + '/';
const url = lang => base + directory(lang);
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const json = data => JSON.stringify(data).replaceAll('<','\\u003c');
const template = fs.readFileSync(path.join(__dirname, 'home.tmpl'), 'utf8');
const check = process.argv.includes('--check');
function write(name, contents) {
  const target = path.join(__dirname,'..',name);
  if (check) {
    if (fs.readFileSync(target,'utf8') !== contents) throw Error('Out of date: ' + name);
  } else {
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target, contents);
  }
}

// The root retains the original language behavior. A language-specific link
// always wins over browser preferences. Keep the query string and fragment.
const redirect = `<script>
    (() => {
      const old = new URL(location.href);
      const tag = (old.searchParams.get('lang') || navigator.language || 'en').toLowerCase().replace(/_/g,'-');
      const lang = /^zh-(hant|tw|hk|mo)/.test(tag) ? 'zh-Hant' : /^zh/.test(tag) ? 'zh-Hans' : tag.split('-')[0];
      if (!['zh-Hans','zh-Hant','ja','ko','th'].includes(lang)) return;
      old.searchParams.delete('lang');
      const next = new URL(lang + '/' + (old.protocol === 'file:' ? 'index.html' : ''), old);
      next.search = old.search;
      next.hash = old.hash;
      location.replace(next);
    })();
  </script>`;

function metadata(lang, c) {
  const canonical = url(lang);
  const app = {
    '@type': 'MobileApplication', '@id': base + '#app',
    name: 'CafBeat', alternateName: '咖律', softwareVersion: '2.0',
    applicationCategory: 'LifestyleApplication', operatingSystem:'iOS 18+',
    availableOnDevice: 'iPhone', inLanguage: languages,
    url: canonical, downloadUrl: storeURL, sameAs: storeURL,
    image: base + 'assets/icon.png', description: c.intro,
    screenshot: ['score','scanner','bed22','wk1','album0'].map(id => base + 'assets/' + lang + '/' + id + '.webp'),
    offers: {'@type':'Offer', price:0, url:storeURL, description:c.faqItems.free[1]}
  };
  const questions = Object.entries(c.faqItems).map(([key,[question, answer]]) => ({
    '@type':'Question', '@id':canonical + '#faq-' + key, name:question,
    acceptedAnswer:{'@type':'Answer',text:answer}
  }));
  const graph = {
    '@context':'https://schema.org',
    '@graph': [
      {'@type':'WebPage','@id':canonical,url:canonical,name:c.title,description:c.description,
       inLanguage:lang,mainEntity:{'@id':app['@id']},hasPart:{'@id':canonical+'#support'}},
      app,
      {'@type':'FAQPage','@id':canonical+'#support',name:c.faq,inLanguage:lang,
       about:{'@id':app['@id']},mainEntity:questions}
    ]
  };
  return [
    '<title>'+esc(c.title)+'</title>',
    '<meta name="description" content="'+esc(c.description)+'">',
    '<link rel="canonical" href="'+canonical+'">',
    ...languages.map(l => '<link rel="alternate" hreflang="'+l+'" href="'+url(l)+'">'),
    '<link rel="alternate" hreflang="x-default" href="'+base+'">',
    '<link rel="sitemap" type="application/xml" href="'+base+'sitemap.xml">',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="CafBeat">',
    '<meta property="og:title" content="'+esc(c.title)+'">',
    '<meta property="og:description" content="'+esc(c.description)+'">',
    '<meta property="og:url" content="'+canonical+'">',
    '<meta property="og:locale" content="'+locales[lang]+'">',
    '<meta property="og:image" content="'+base+'assets/cover.jpg">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<script type="application/ld+json">'+json(graph)+'</script>'
  ].join('\n  ');
}

for (const lang of languages) {
  const c = pages[lang];
  const root = lang === 'en' ? '' : '../';
  const related = {
    batch:['scan', c.batch], music:['listen', c.play],
    estimate:['caffeine', c.caffeine], export:['books', c.album + ' · ' + c.annual]
  };
  const values = Object.fromEntries(Object.entries(c).filter(([,v])=>typeof v==='string').map(([k,v])=>[k,esc(v)]));
  Object.assign(values, {
    lang, root, storeURL, languageName: labels[lang],
    head:metadata(lang,c), redirect:lang === 'en' ? redirect : '',
    strings:json({root,play:c.play,pause:c.pause,days:c.days,error:c.error,monthly:c.monthly,close:c.close}),
    options:languages.map(l => '<option lang="'+l+'" value="'+l+'"'+(l===lang ? ' selected' : '')+'>'+labels[l]+'</option>').join('\n          '),
    localeLinks:languages.map(l => '<a href="'+(root+directory(l)||'./')+'" hreflang="'+l+'" lang="'+l+'"'+(l===lang ? ' aria-current="page"' : '')+'>'+labels[l]+'</a>').join('\n      '),
    faqItems:Object.entries(c.faqItems).map(([key,[q,a]]) => {
      const [target, text] = related[key] || [];
      const link = target ? '<a class="related" href="#'+target+'">'+esc(text)+' <span aria-hidden="true">↑</span></a>' : '';
      return '<details id="faq-'+key+'"><summary>'+esc(q)+'</summary><p>'+esc(a)+'</p>'+link+'</details>';
    }).join('\n        '),
    scoreAlt:esc(c.song), scannerAlt:esc(c.scan+' · '+c.camera), bed22Alt:esc(c.caffeine+' · 22:00'),
    wk1Alt:esc(c.widgets+' · '+c.week), album0Alt:esc(c.books+' · '+c.album)
  });
  const page=template.replace(/{{(\w+)}}/g,(_,key)=>{
    if (values[key] === undefined) throw Error('Missing '+lang+' '+key);
    return values[key];
  }).replace(/^ +$/gm,'');
  write(directory(lang)+'index.html',page);
}
write('sitemap.xml', [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...languages.map(lang=>'  <url><loc>'+url(lang)+'</loc></url>'),
  '</urlset>', ''
].join('\n'));
