// node src/build.cjs [--check] [--report <outside-directory>]  •  Node 18+, no packages
const fs = require('node:fs');
const path = require('node:path');
const pages = require('../assets/languages.js');
const {siteOrigin,basePath,languages,guideLanguages,guidePath,storyPath,store} = require('./config.json');
const resolveStore = require('./store.cjs');
const base = siteOrigin + basePath;
const tags = Object.keys(languages);
const appID = base+'#app';
const guides = Object.fromEntries(guideLanguages.map(l => [l,require('./'+l+'.json')]));
const scan='scan-coffee-label', batch='import-coffee-photos', music='coffee-melody',
  bed='caffeine-at-bedtime', widget='coffee-widget';
const topics = {
  [scan]:{art:['ticket0','scanner'], related:[batch,music], anchors:['recognition']},
  [batch]:{art:['batch','album0'], related:[scan,music], anchors:['selection','review','save','monthly-journal']},
  [music]:{art:['score'], related:[batch,widget], anchors:['week','tuesday','sounds','rests']},
  [bed]:{art:['bed22','bed23'], related:[scan,widget], anchors:['drinks','estimate']},
  [widget]:{art:['day1','wk1','mo0'], related:[scan,bed], anchors:['edit']}
};
const directory = (l,t='home') => languages[l].path + (t==='home' ? '' : t==='story'?storyPath:guidePath+t+'/');
const url = (l,t) => base + directory(l,t);
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const json = data => JSON.stringify(data).replaceAll('<','\\u003c');
const strings = obj => Object.fromEntries(Object.entries(obj).filter(([,v])=>typeof v==='string').map(([k,v])=>[k,esc(v)]));
const site = path.resolve(__dirname,'..');
const check = process.argv.includes('--check');
function write(name, contents) {
  const target=path.join(site,name);
  if (check) {
    if (fs.readFileSync(target,'utf8')!==contents) throw Error('Out of date: '+name);
  } else {
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target, contents);
  }
}
function render(name, values) {
  const template = fs.readFileSync(path.join(__dirname,name+'.tmpl'),'utf8');
  return template.trimEnd().replace(/{{(\w+)}}/g,(_,key)=>{
    if (typeof values[key]!=='string') throw Error('Missing '+name+' '+values.lang+' '+key);
    return values[key];
  }).replace(/^ +$/gm,'');
}

// No locale inference or arbitrary destination. A clean path always wins.
const aliases=Object.fromEntries(tags.flatMap(l=>languages[l].aliases.map(alias=>[alias,directory(l)])));
const redirect = `<script>
    (() => {
      const from = new URL(location.href);
      const tags = from.searchParams.getAll('lang');
      if (tags.length !== 1) return;
      const tag = tags[0].toLowerCase().replaceAll('_','-');
      const aliases = ${json(aliases)};
      if (!Object.prototype.hasOwnProperty.call(aliases, tag) || !aliases[tag]) return;
      from.searchParams.delete('lang');
      const to = new URL((aliases[tag] || './') + (from.protocol === 'file:' ? 'index.html' : ''), from);
      to.search = from.search;
      to.hash = from.hash;
      location.replace(to);
    })();
  </script>`;

function metadata(lang, topic, c, guide) {
  const story=topic==='story';
  const canonical=url(lang,topic);
  const title = guide ? guide.h1+' · '+(lang==='zh-Hans'?'咖律 CafBeat':'CafBeat') : c.title;
  const description=guide ? guide.answer : c.description;
  const versions=guide ? guideLanguages : tags;
  const page={'@type':'WebPage','@id':canonical,url:canonical,name:title,description,inLanguage:lang,about:{'@id':appID}};
  const graph=[page];
  if (!guide) {
    page.mainEntity={'@id':appID};
    page.hasPart={'@id':canonical+'#support'};
    graph.push(
      {'@type':'WebSite','@id':base+'#site',name:'CafBeat',url:base,inLanguage:tags},
      {'@type':'MobileApplication','@id':appID,name:'CafBeat',alternateName:'咖律',softwareVersion:'2.0',
        applicationCategory:'LifestyleApplication',operatingSystem:'iOS 18+',availableOnDevice:'iPhone',
        inLanguage:tags,url:base,downloadUrl:store.defaultURL,sameAs:store.defaultURL,
        image:base+'assets/icon.png',description:c.intro,
        screenshot:['score','scanner','bed22','wk1','album0'].map(id=>base+'assets/'+lang+'/'+id+'.webp')},
      {'@type':'FAQPage','@id':canonical+'#support',name:c.faq,inLanguage:lang,about:{'@id':appID},
        mainEntity:Object.entries(c.faqItems).map(([key,[question,answer]])=>({
          '@type':'Question','@id':canonical+'#faq-'+key,name:question,acceptedAnswer:{'@type':'Answer',text:answer}
        }))}
    );
  } else {
    page.breadcrumb={'@id':canonical+'#breadcrumb'};
    graph.push({'@type':'BreadcrumbList','@id':page.breadcrumb['@id'],itemListElement:[
      {'@type':'ListItem',position:1,name:'CafBeat',item:url(lang)},
      {'@type':'ListItem',position:2,name:story?guide.name:c.guides[topic],item:canonical}
    ]});
  }
  const image=story ? base+'assets/vinyl.webp' : base+'assets/'+lang+'/'+(guide?topics[topic].art.at(-1):'score')+'.webp';
  return [
    '<title>'+esc(title)+'</title>',
    '<meta name="description" content="'+esc(description)+'">',
    '<link rel="canonical" href="'+canonical+'">',
    ...versions.map(l=>'<link rel="alternate" hreflang="'+l+'" href="'+url(l,topic)+'">'),
    '<link rel="alternate" hreflang="x-default" href="'+url('en',topic)+'">',
    '<link rel="sitemap" type="application/xml" href="'+base+'sitemap.xml">',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="CafBeat">',
    '<meta property="og:title" content="'+esc(title)+'">',
    '<meta property="og:description" content="'+esc(description)+'">',
    '<meta property="og:url" content="'+canonical+'">',
    '<meta property="og:locale" content="'+languages[lang].locale+'">',
    '<meta property="og:image" content="'+image+'">',
    '<meta property="og:image:alt" content="'+esc(story?guide.alt:guide?guide.alts.at(-1):c.song)+'">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<script type="application/ld+json">'+json({'@context':'https://schema.org','@graph':graph})+'</script>'
  ].join('\n  ');
}

function localeLinks(lang,topic,root) {
  return tags.map(l=>{
    const fallback=topic!=='home' && !guideLanguages.includes(l);
    const dest=fallback?'home':topic;
    const link=(root+directory(l,dest)||'./')+(l==='en'&&dest==='home'?'?lang=en':'');
    const label=languages[l].name+(fallback?' · '+languages[l].home:'');
    return `<a href="${link}" hreflang="${l}" lang="${l}"${fallback?' data-home':''}${lang===l?' aria-current="page"':''}>${esc(label)}</a>`;
  }).join('\n        ');
}
function homeValues(c, v) {
  const targetLang = guideLanguages.includes(v.lang) ? v.lang : 'en';
  const href = (topic,hash='')=>v.root+directory(targetLang,topic)+hash;
  const link = (topic,hash='',key=topic)=> `<a href="${href(topic,hash)}" hreflang="${targetLang}">${esc(c.guides[key])}${targetLang!==v.lang?' · '+esc(c.fallback):''} <span aria-hidden="true">→</span></a>`;
  const faqLinks={
    batch:link(batch,'',c.guides.batchSteps?'batchSteps':batch), limit:link(batch,'#selection'), recognition:link(scan,'#recognition'),
    music:link(music), empty:link(music,'#rests'), estimate:link(bed,'#estimate'),
    export:link(batch,'#monthly-journal','album'),
    storage:`<a href="https://wrzxnx.github.io/cafbeat-privacy/?lang=${v.lang}">${v.privacy} →</a>`
  };
  return {
    storyLink:guides[v.lang] ? `<div class="wrap story-link"><a href="${v.root+directory(v.lang,'story')}">${esc(guides[v.lang].story.entry)} <span aria-hidden="true">→</span></a></div>` : '',
    melodyLinks:link(music),scanLinks:link(scan)+link(batch),booksLinks:link(batch,'#monthly-journal','album'),
    caffeineLinks:link(bed),widgetsLinks:link(widget),
    faqItems:Object.entries(c.faqItems).map(([key,[q,a]])=>{
      const extra=faqLinks[key]?'<div class="related">'+faqLinks[key]+'</div>':'';
      return `<details id="faq-${key}"><summary>${esc(q)}</summary><p>${esc(a)}</p>${extra}</details>`;
    }).join('\n        '),
    scoreAlt:esc(c.song),scannerAlt:esc(c.scan+' · '+c.camera),bed22Alt:esc(c.caffeine+' · 22:00'),
    wk1Alt:esc(c.widgets+' · '+c.week),album0Alt:esc(c.books+' · '+c.album)
  };
}
function guideValues(c,v,g) {
  const {lang,topic,root}=v;
  const d=guides[lang], spec=topics[topic];
  const link=t=>root+directory(lang,t);
  const images=spec.art.map((id,i)=>{
    const src=root+'assets/'+lang+'/'+id+'.webp';
    return `<a href="${src}" data-zoom aria-haspopup="dialog"><img src="${src}" alt="${esc(g.alts[i])}"></a>`;
  }).join('');
  const steps=g.steps.map(([heading,detail],i)=>{
    const id=spec.anchors[i];
    return `<li${id?' id="'+id+'"':''}><h3>${esc(heading)}</h3><p>${esc(detail)}</p></li>`;
  }).join('\n          ');
  return {
    ...strings(d),...strings(g),images,steps,topicName:esc(c.guides[topic]),
    jumpTarget:topic===music?'listen':'steps',
    quickPlay:topic===batch ? `<button type="button" data-month aria-haspopup="dialog"><svg aria-hidden="true"><use href="#play"/></svg>${v.monthly}</button>` : '',
    pitfall:esc(g.tip),limits:esc(g.access),tip:esc(d.tip),access:esc(d.access),
    monthCopy:g.month ? `<div class="listen-note"><p>${esc(g.month)}</p>${v.monthButton}</div>` : '',
    source:topic===widget ? `<a class="under" href="${d.appleURL}">${esc(d.apple)} ↗</a>` : '',
    photoLink:topic===scan ? `<a class="under" href="${link(batch)}">${esc(c.guides[batch])} →</a>` : '',
    related:spec.related.map(t=>`<a href="${link(t)}">${esc(d.topics[t].h1)} <span aria-hidden="true">→</span></a>`).join('\n      ')
  };
}

function storyValues(c,v,g) {
  return {
    ...strings(g),
    paragraphs:g.paragraphs.map(p=>'<p>'+esc(p)+'</p>').join('\n      '),
    links:[batch,music].map(t=>`<a href="${v.root+directory(v.lang,t)}">${esc(c.guides[t])} →</a>`).join('')
  };
}

const urls=[], warnings=new Set();
const pageRows=[['语言','页面','标题','规范地址（本地待发布）','站点相对文件']];
const buttons=[['语言','页面','按钮','首选商店目标','最终商店目标','实际 href','带官网活动','回退','原因 / 待核验','地区 iPhone 检查']];
for (const lang of tags) {
  const c=pages[lang];
  for (const topic of ['home',...(guideLanguages.includes(lang)?[...Object.keys(topics),"story"]:[])]) {
    const dir=directory(lang,topic);
    const root='../'.repeat(dir.split('/').length-1);
    const story=topic==='story';
    const guide=story ? guides[lang].story : topic!=='home' ? guides[lang].topics[topic] : null;
    const dest=resolveStore(store,topic);
    const hasMonth=!guide || !!guide.month;
    const v={
      ...strings(c),lang,topic,root,home:guide?root+directory(lang)+(lang==='en'?'?lang=en':''):'',languageName:languages[lang].name,
      storeURL:esc(dest.href),head:metadata(lang,topic,c,guide),redirect:!dir?redirect:'',
      strings:json({root,play:c.play,pause:c.pause,days:c.days,error:c.error,monthly:c.monthly,close:c.close}),
      localeLinks:localeLinks(lang,topic,root),
      monthAudio:hasMonth ? `<audio id="month-audio" controls preload="none" src="${root}assets/audio/month.wav" hidden></audio>` : ''
    };
    v.player=!guide||topic===music?render('player',v):'';
    v.monthButton=hasMonth?render('month',v):'';
    v.storeButton=render('store',v);
    const template=story?'story':guide?'guide':'home';
    const view=story?storyValues(c,v,guide):guide?guideValues(c,v,guide):homeValues(c,v);
    v.main=render(template,{...v,...view});
    write(dir+'index.html',render('layout',v)+'\n');
    urls.push(url(lang,topic));
    pageRows.push([lang,topic,guide?guide.h1:c.title,url(lang,topic),dir+'index.html']);
    for(const position of (guide?['页首','正文']:['页首','首屏','页尾'])) {
      buttons.push([lang,topic,position,dest.preferred,dest.target,dest.href,dest.campaign?'是':'否',
        dest.fallback?'是':'否',dest.warnings.join(' / '),'待验证']);
    }
    dest.warnings.forEach(w=>warnings.add(w));
  }
}
write('sitemap.xml', [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...urls.map(u=>'  <url><loc>'+u+'</loc></url>'),
  '</urlset>', ''
].join('\n'));

const arg=process.argv.indexOf('--report');
if (arg!==-1) {
  const out=path.resolve(process.argv[arg+1]);
  if (out===site || out.startsWith(site+path.sep)) throw Error('Keep verification files outside the public website');
  fs.mkdirSync(out,{recursive:true});
  const csv=rows=>'\uFEFF'+rows.map(row=>row.map(s=>'"'+s.replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';
  fs.writeFileSync(path.join(out,'pages.csv'),csv(pageRows));
  fs.writeFileSync(path.join(out,'downloads.csv'),csv(buttons));
}
console.log(`${check?'Checked':'Built'} ${urls.length} pages · ${buttons.length-1} download links`);
for(const line of warnings) console.warn(line);
