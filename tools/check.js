#!/usr/bin/env node
/*
 * Шежіре деректерінің тұтастығын тексеру: node tools/check.js
 * Сайт статикалық, деректер index.html-де тұрады (JS-сіз де оқылады). Бұл скрипт
 * жазбаларды, күндерді, кезеңдерді, дереккөздерді және ішкі сілтемелерді өзара салыстырады.
 * Тәуелділіксіз, тек Node.js. Қате болса, шығу коды 1.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const errors = [];
const fail = (msg) => errors.push(msg);

// shortcut: регулярлы өрнектер index.html-дің тұрақты белгілеуіне сүйенеді; белгілеу күрделенсе, DOM талдағышқа көшу керек
const all = (re, s = html) => [...s.matchAll(re)];
const attr = (tag, name) => { const m = tag.match(new RegExp('\\s' + name + '="([^"]*)"')); return m ? m[1] : null; };

/* ---------- Кезеңдер мен жылдар ---------- */
const CATS = { memleket: 'Мемлекет', alem: 'Әлем', ekonomika: 'Экономика', qauipsizdik: 'Қауіпсіздік', madeniet: 'Мәдениет пен білім' };
const sheets = all(/<section class="sheet sheet--(p\d)" id="(p\d)"[^>]*>([\s\S]*?)(?=<section class="sheet |$)/g);
const entries = [];
const seenIds = new Set();
let lastDate = '';

for (const [, cls, id, body] of sheets) {
  if (cls !== id) fail(`кезең ${id}: класы ${cls} сәйкес емес`);
  const range = body.match(/<p class="sheet__meta"><span>(\d{4})–(\d{4})<\/span><span>(\d+) оқиға<\/span>/);
  if (!range) { fail(`кезең ${id}: жылдар аралығы немесе оқиға саны жоқ`); continue; }
  const [y0, y1, claimed] = [+range[1], +range[2], +range[3]];
  let count = 0;
  for (const [, yTag, yBody] of all(/(<div class="yr" [^>]*>)([\s\S]*?)(?=<div class="yr" |$)/g, body)) {
    const year = +attr(yTag, 'data-year');
    if (attr(yTag, 'id') !== 'y' + year) fail(`жыл ${year}: id="${attr(yTag, 'id')}" күтілген y${year}`);
    if (year < y0 || year > y1) fail(`жыл ${year}: ${id} кезеңінің ${y0}–${y1} аралығынан тыс`);
    for (const [, aTag, aBody] of all(/(<article class="entry(?: [^"]*)?"[^>]*>)([\s\S]*?)<\/article>/g, yBody)) {
      count++;
      const eid = attr(aTag, 'id'), cat = attr(aTag, 'data-cat');
      const dt = (aBody.match(/<time datetime="([^"]+)">/) || [])[1];
      const title = aBody.match(/<h4 class="entry__title" id="([^"]+)">([^<]+)<\/h4>/) || [];
      const where = `жазба ${eid}`;
      if (seenIds.has(eid)) fail(`${where}: id қайталанады`);
      seenIds.add(eid);
      // Нақты күні расталмаған оқиғалар ай дәлдігімен беріледі (YYYY-MM)
      if (!dt || !/^\d{4}-\d{2}(-\d{2})?$/.test(dt)) { fail(`${where}: datetime жоқ немесе YYYY-MM(-DD) емес`); continue; }
      const full = dt.length === 7 ? dt + '-01' : dt, d = new Date(full + 'T00:00:00Z');
      if (isNaN(d) || d.toISOString().slice(0, 10) !== full) fail(`${where}: ${dt} — күнтізбеде жоқ күн`);
      if (!eid.startsWith('e-' + dt)) fail(`${where}: id күнмен (${dt}) басталмайды`);
      if (+dt.slice(0, 4) !== year) fail(`${where}: ${dt} ${year} жылының ішінде тұр`);
      if (dt < lastDate) fail(`${where}: ${dt} алдыңғы жазбадан (${lastDate}) ерте, хронология бұзылған`);
      lastDate = dt;
      if (!CATS[cat]) fail(`${where}: белгісіз санат "${cat}"`);
      else if (!aBody.includes(`<use href="#i-${cat}"></use></svg>${CATS[cat]}</p>`)) fail(`${where}: санат белгісі мен атауы ${cat}-ке сәйкес емес`);
      if (title[1] !== eid + '-t' || !title[2] || !title[2].trim()) fail(`${where}: тақырып жоқ немесе id="${title[1]}"`);
      if (!/<p class="entry__sum">[^<]+/.test(aBody)) fail(`${where}: қысқаша мазмұны жоқ`);
      const srcs = all(/<ul class="entry__src">([\s\S]*?)<\/ul>/g, aBody).flatMap((m) => all(/<a href="([^"]+)"/g, m[1]).map((x) => x[1]));
      if (!srcs.length) fail(`${where}: дереккөз жоқ`);
      entries.push({ id: eid, dt, year, cat, period: id, srcs });
    }
  }
  if (count !== claimed) fail(`кезең ${id}: тақырыпта ${claimed} оқиға, іс жүзінде ${count}`);
}

if (!entries.length) fail('бірде-бір жазба табылмады — белгілеу өзгерген болуы мүмкін');
const total = html.match(/(\d+) оқиға · (\d+) кезең · 1991–2026/) || [];
if (+total[1] !== entries.length) fail(`шежіре кіріспесінде ${total[1]} оқиға, іс жүзінде ${entries.length}`);
if (+total[2] !== sheets.length) fail(`шежіре кіріспесінде ${total[2]} кезең, іс жүзінде ${sheets.length}`);

/* ---------- Жыл сызғышы ---------- */
const byYear = {};
entries.forEach((e) => { byYear[e.year] = (byYear[e.year] || 0) + 1; });
const railYears = new Set();
for (const [tag] of all(/<a href="#y\d{4}" data-year="\d{4}"[^>]*>/g)) {
  const y = attr(tag, 'data-year'), n = +((attr(tag, 'aria-label') || '').match(/(\d+) оқиға/) || [])[1];
  railYears.add(+y);
  if (!byYear[y]) fail(`жыл сызғышы: ${y} жылына сілтеме бар, бірақ жазба жоқ`);
  else if (n !== byYear[y]) fail(`жыл сызғышы: ${y} — белгіде ${n} оқиға, іс жүзінде ${byYear[y]}`);
}
Object.keys(byYear).forEach((y) => { if (!railYears.has(+y)) fail(`жыл сызғышы: ${y} жылы жоқ`); });

/* ---------- Дереккөздер ---------- */
const ids = new Set(all(/\sid="([^"]+)"/g).map((m) => m[1]));
const items = all(/<li class="src-item" value="(\d+)"><a href="([^"]+)"[^>]*>[\s\S]*?<span class="src-item__used">Шежіреде: ([\s\S]*?)<\/span><\/li>/g);
const srcMap = new Map();
items.forEach(([, num, url, used], i) => {
  if (+num !== i + 1) fail(`дереккөз ${url}: реттік нөмір ${num}, күтілген ${i + 1}`);
  if (srcMap.has(url)) fail(`дереккөз ${url}: тізімде қайталанады`);
  const refs = all(/<a href="#([^"]+)">([^<]+)<\/a>/g, used);
  if (!refs.length) fail(`дереккөз ${num}: бірде-бір сілтемесі жоқ`);
  refs.forEach(([, id, text]) => {
    if (!id.startsWith('e-')) { if (!ids.has(id)) fail(`дереккөз ${num}: #${id} жоқ`); return; }
    const e = entries.find((x) => x.id === id);
    if (!e) return fail(`дереккөз ${num}: #${id} жазбасы жоқ`);
    const want = e.dt.split('-').reverse().join('.');
    if (text !== want) fail(`дереккөз ${num}: #${id} сілтемесінің мәтіні ${text}, ал күні ${want}`);
    if (!e.srcs.includes(url)) fail(`дереккөз ${num}: #${id} жазбасы бұл дереккөзге сілтемейді`);
  });
  srcMap.set(url, refs.map((r) => r[1]));
});
const claimedSrc = +((html.match(/Шежіреде (\d+) дереккөз қолданылды/) || [])[1]);
if (claimedSrc !== items.length) fail(`дереккөздер кіріспесінде ${claimedSrc}, тізімде ${items.length}`);
entries.forEach((e) => e.srcs.forEach((u) => {
  if (!srcMap.has(u)) fail(`жазба ${e.id}: ${u} дереккөздер тізімінде жоқ`);
  else if (!srcMap.get(u).includes(e.id)) fail(`жазба ${e.id}: дереккөздер тізімі ${u} үшін бұл жазбаны көрсетпейді`);
}));

/* ---------- Сілтемелер мен файлдар ---------- */
for (const [tag, href] of all(/<a\s[^>]*href="([^"]*)"[^>]*>/g).map((m) => [m[0], m[1]])) {
  if (href === '#' || href === '') fail(`бос сілтеме: ${tag.slice(0, 80)}`);
  else if (href.startsWith('#') && !ids.has(href.slice(1))) fail(`ішкі сілтеме ${href}: мұндай id жоқ`);
  else if (/^https?:/.test(href)) {
    if (!href.startsWith('https://')) fail(`қорғалмаған сілтеме: ${href}`);
    if (attr(tag, 'target') !== '_blank' || !/noopener/.test(attr(tag, 'rel') || '')) fail(`сыртқы сілтеме ${href}: target="_blank" rel="noopener" жоқ`);
  }
}
for (const [, ref] of all(/<use href="#([^"]+)"/g)) if (!ids.has(ref)) fail(`белгі #${ref}: <symbol> жоқ`);
for (const [, attrName, ref] of all(/\s(src|href|srcset)="((?:assets|css|js)\/[^"\s]+)/g)) {
  if (!fs.existsSync(path.join(ROOT, ref))) fail(`${attrName}: ${ref} файлы жоқ`);
}
for (const [, ref] of all(/url\(["']?\.\.\/(assets\/[^"')]+)/g, fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8'))) {
  if (!fs.existsSync(path.join(ROOT, ref))) fail(`css: ${ref} файлы жоқ`);
}

/* ---------- Нәтиже ---------- */
const catCount = {};
entries.forEach((e) => { catCount[e.cat] = (catCount[e.cat] || 0) + 1; });
console.log(`Жазба: ${entries.length} · кезең: ${sheets.length} · жыл: ${Object.keys(byYear).length} · дереккөз: ${items.length}`);
console.log('Санаттар: ' + Object.keys(CATS).map((c) => `${CATS[c]} ${catCount[c] || 0}`).join(' · '));
if (errors.length) {
  console.error(`\n${errors.length} қате:`);
  errors.forEach((e) => console.error(' ✗ ' + e));
  process.exit(1);
}
console.log('Барлығы дұрыс ✓');
