'use strict';
importScripts('./offline-index.js');

const scope = self.registration.scope;
const prefix = 'shezhire:' + scope + ':';
const version = prefix + release;
const url = path => new URL(path, scope).href;
const resources = new Map(Object.values(packages).flat().map(file => [url(file[0]), file]));
const transfers = new Map();
const required = ['base', 'chronicle'];
const size = files => files.reduce((sum, file) => sum + file[1], 0);

async function checked(response, [, length, digest]) {
  if (!response?.ok || response.redirected) return false;
  const bytes = await response.clone().arrayBuffer();
  if (bytes.byteLength !== length) return false;
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('') === digest;
}

async function inspect(cache, key) {
  let bytes = 0;
  for (const file of packages[key]) {
    if (await checked(await cache.match(url(file[0])), file)) bytes += file[1];
  }
  return {key, bytes, total: size(packages[key]), busy: transfers.has(key), required: required.includes(key)};
}

async function download(cache, key, report = () => {}) {
  if (transfers.has(key)) return;
  const controller = new AbortController();
  transfers.set(key, controller);
  try {
    let bytes = 0;
    const files = packages[key];
    for (const file of files) {
      controller.signal.throwIfAborted();
      const path = url(file[0]);
      if (!await checked(await cache.match(path), file)) {
        const response = await fetch(path, {cache: 'no-store', signal: controller.signal, redirect: 'error'});
        if (!await checked(response, file)) throw Error('integrity');
        await cache.put(path, response);
      }
      bytes += file[1];
      report({key, bytes, total: size(files), busy: true});
    }
    const result = await inspect(cache, key);
    if (result.bytes !== result.total) throw Error('integrity');
  } finally {
    transfers.delete(key);
  }
}

// Жаңа нұсқа барлық ашық сабақтар жабылған соң ғана іске қосылады.
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(version);
  const previous = (await caches.keys()).find(name => name.startsWith(prefix) && name !== version);
  const old = previous && await caches.open(previous);
  try {
    for (const key of Object.keys(packages)) {
      if (!required.includes(key) && old && !await old.match(url(packages[key][0][0]))) continue;
      if (!old && key === 'museum') continue;
      await download(cache, key);
    }
  } catch (error) {
    await caches.delete(version);
    throw error;
  }
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if (name.startsWith(prefix) && name !== version) await caches.delete(name);
    if (name.startsWith('shezhire-study-') && await (await caches.open(name)).match(url('index.html')))
      await caches.delete(name);
  }
  await self.clients.claim();
})()));

self.addEventListener('message', event => event.waitUntil((async () => {
  const {action, key} = event.data || {};
  const reply = data => event.ports[0]?.postMessage(data);
  try {
    const cache = await caches.open(version);
    if (Object.hasOwn(packages, key)) {
      if (action === 'cancel') transfers.get(key)?.abort();
      if (action === 'download') await download(cache, key, progress => reply({progress}));
      if (action === 'remove' && !transfers.has(key) && !required.includes(key)) {
        for (const [path] of packages[key]) await cache.delete(url(path));
      }
    }
    reply({release, rows: await Promise.all(Object.keys(packages).map(k => inspect(cache, k)))});
  } catch (error) {
    reply({error: error.message === 'integrity' ? 'integrity' : error.name});
  }
})()));

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const target = new URL(request.url);
  const navigation = request.mode === 'navigate';
  if (navigation) {
    target.search = '';
    if (target.href === scope) target.pathname += 'index.html';
  }
  if (!resources.has(target.href) && !navigation) return;
  event.respondWith((async () => {
    const cache = await caches.open(version);
    if (resources.has(target.href)) {
      const saved = await cache.match(target.href);
      if (saved) return saved;
    }
    try {
      const response = await fetch(request);
      const file = resources.get(target.href);
      if (file && !await checked(response, file)) throw Error('integrity');
      return response;
    } catch (error) {
      if (navigation) return await cache.match(url('index.html')) || Response.error();
      throw error;
    }
  })());
});
