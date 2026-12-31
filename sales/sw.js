// Charpai Sales: a copy of the app kept on each device (31 Dec 2026). GitHub sends the 540 KB page slowly (4-10 s), so the app opens from
// the device's copy at once and looks for a new version behind it. Only the page itself is kept here: Firebase, prices, clients, fonts and
// every other request go straight to the internet as before.
// version.json (written by deploy.py) says what is live: {build, must, bad, off}
//   build = the live page   must = a device on anything older has to take the new one (deploy.py --urgent)
//   bad   = builds taken back with --undo   off = true: throw the copy away and work as before (deploy.py --no-copy)
// Every opening checks version.json here, outside the page, so even a page that does not start is replaced on the next opening.
const BOX = 'charpai-app', KEY = '/sales/', IS = /^\/sales\/?(index\.html)?$/;
const buildOf = t => (t.slice(-200).match(/<!-- build (\S+) -->\s*$/) || [])[1] || '';
const good = t => t.length > 200000 && t.includes('apiKey') && buildOf(t);   // a page cut off half way has no build line at its end
const kept = async () => (await caches.open(BOX)).match(KEY);
const keptBuild = async () => { const r = await kept(); return r ? r.headers.get('x-build') || '' : ''; };
async function keep(res, want){
  if (!res || !res.ok) return '';
  const t = await res.text(), b = good(t); if (!b || (want && b !== want)) return '';   // GitHub may still hand out the page before
  await (await caches.open(BOX)).put(KEY, new Response(t, {headers: {'content-type': 'text/html; charset=utf-8', 'x-build': b}}));
  return b;
}
const tell = async m => { for (const c of await self.clients.matchAll({type: 'window', includeUncontrolled: true})) c.postMessage(m); };
let busy = null;
const check = () => busy = busy || look().catch(() => {}).finally(() => { busy = null; });
async function look(){
  const r = await fetch('/sales/version.json?t=' + Date.now(), {cache: 'no-store'}); if (!r.ok) return;
  const v = await r.json(); if (!v || !v.build) return;
  if (v.off) { await caches.delete(BOX); await self.registration.unregister(); return; }
  let have = await keptBuild();
  if (have !== v.build) try { have = await keep(await fetch('/sales/', {cache: 'only-if-cached', mode: 'same-origin'}), v.build) || have; } catch (_) {}   // the page this device has just downloaded: not twice
  if (have !== v.build) have = await keep(await fetch('/sales/index.html?b=' + encodeURIComponent(v.build), {cache: 'no-store'}), v.build) || have;
  if (have === v.build) await tell({charpai: 'version', build: have, must: v.must || '', bad: v.bad || []});   // each open page compares it with its own
}
self.addEventListener('install', e => { self.skipWaiting(); });
// Nothing slow in here: every opening waits until activate is over (31 Dec: a download here held the next opening for 7 s). The page asks for the first check.
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });
self.addEventListener('message', e => { if (e.data === 'check') e.waitUntil(check()); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.mode !== 'navigate' || e.request.method !== 'GET' || u.origin !== location.origin || !IS.test(u.pathname)) return;
  e.respondWith(kept().catch(() => null).then(r => r || fetch(e.request)));
  e.waitUntil(new Promise(ok => setTimeout(ok, 1500)).then(check));   // the opening itself goes first
});
