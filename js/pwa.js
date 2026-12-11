// PWA: registrazione del service worker, banner di aggiornamento.
const $ = (id) => document.getElementById(id);
let reg = null, reloading = false;
let checking = null, lastCheck = -Infinity, retry = null;
const watched = new WeakSet();
let controlled = 'serviceWorker' in navigator && !!navigator.serviceWorker.controller;

function idle() {
  return !document.hidden && ['intro', 'pause', 'end'].some(id => {
    const el = $(id); return el && !el.classList.contains('hidden');
  });
}

function showBanner(worker) {
  if (!navigator.serviceWorker.controller || worker.state !== 'installed') return;
  const b = $('upd'); if (!b) return; b.classList.remove('hidden');
  const button = $('updgo'); button.disabled = false; button.textContent = 'AGGIORNA';
  button.onclick = () => {
    const next = reg.waiting || worker;
    button.disabled = true; button.textContent = '…';
    next.postMessage('SKIP_WAITING');
    clearTimeout(retry);
    retry = setTimeout(() => { if (!reloading) showBanner(reg.waiting || worker); }, 15000);
  };
}
function watch(worker) {
  if (!worker || watched.has(worker)) return;
  watched.add(worker);
  const changed = () => { if (worker.state === 'installed') showBanner(worker); };
  worker.addEventListener('statechange', changed); changed();
}
function check(force = false) {
  if (!reg || !idle() || navigator.onLine === false || checking) return checking;
  if (!force && Date.now() - lastCheck < 30000) return;
  lastCheck = Date.now();
  if (reg.waiting) showBanner(reg.waiting);
  checking = reg.update().then(() => {
    watch(reg.installing); if (reg.waiting) showBanner(reg.waiting);
  }).catch(() => {}).finally(() => { checking = null; });
  return checking;
}
if ('serviceWorker' in navigator) {
  const boot = async () => {
    try {
      reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
      reg.addEventListener('updatefound', () => watch(reg.installing));
      watch(reg.installing); if (reg.waiting) showBanner(reg.waiting);
      check(true);
      document.addEventListener('visibilitychange', () => check());
      window.addEventListener('focus', () => check());
      window.addEventListener('pageshow', () => check());
      window.addEventListener('online', () => check(true));
      // Check promptly on menus/pause, never poll or reload during active play.
      setInterval(() => check(), 60 * 1000);
    } catch (e) { console.warn('service worker non disponibile', e); }
  };
  if (document.readyState === 'complete') boot(); else window.addEventListener('load', boot, { once: true });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // The first install merely claims the page; it must not restart game loading.
    if (!controlled) { controlled = true; return; }
    if (reloading) return; reloading = true; clearTimeout(retry); location.reload();
  });
}
