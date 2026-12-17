// Тек жергілікті сабақ пен оның статикалық ресурстары.
const version='shezhire-study-4.0';
const files=['./','index.html','en.html','ru.html','css/style.css','css/study.css','js/main.js','js/lab.js',
  'js/language.js','js/storage.js','js/relief3d.js','js/models3d.js','js/kazakhstan.js','js/course.js','js/study.js',
  'css/atlas.css',
  ...['series','atlas','statistics','family','detective','museum','research','lesson','assistant'].map(name=>'js/'+name+'.js'),
  ...['ballot','book','coin','rig','rocket','sphere','tower','yurt'].map(name=>'assets/museum/'+name+'.png'),
  'assets/favicon.svg','assets/relief.svg','assets/photos/soyuz-tma-18m-2015.jpg',
  ...['literata','geologica','ptsansnarrow-bold','ptsansnarrow-regular'].map(name=>'assets/fonts/'+name+'.woff2')];
const urls=files.map(file=>new URL(file,self.registration.scope).href);
self.addEventListener('install',event=>event.waitUntil(caches.open(version).then(cache=>cache.addAll(urls))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith('shezhire-study-')&&key!==version)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.mode==='navigate' && ['kk','ru','en'].includes(url.searchParams.get('study-lang'))) {
    url.searchParams.delete('study-lang');
  }
  url.hash='';
  if(event.request.method!=='GET'||!urls.includes(url.href))return;
  event.respondWith((async()=>{
    const cache=await caches.open(version);
    const saved=await cache.match(url.href);
    return saved||fetch(event.request);
  })());
});
