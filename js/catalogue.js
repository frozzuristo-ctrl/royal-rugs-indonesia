/* ==========================================================
   ROYAL RUGS: Catalogue (filters, search, sort, product modal)
   ========================================================== */
import { CATALOG } from './catalog-data.js';

const { gsap, Lenis } = window;
const WA_NUMBER = '6282190006260';
const fmt = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const price = (n) => (typeof n === 'number' ? fmt.format(n) : n);
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s-])\S/g, (m) => m.toUpperCase());

/* ---------- Flatten data ---------- */
const PRODUCTS = [];
CATALOG.forEach((coll) => coll.categories.forEach((cat, ci) => cat.products.forEach((p, pi) => {
  const m = p.title.match(/^\s*([A-Z0-9]+)\s*[-–]\s*(.+)$/i);
  const prices = p.sizes.map((s) => s.price).filter((x) => typeof x === 'number');
  PRODUCTS.push({
    ...p, coll, cat, ci, order: PRODUCTS.length,
    code: m ? m[1] : '', name: m ? titleCase(m[2]) : titleCase(p.title),
    min: prices.length ? Math.min(...prices) : Infinity,
    haystack: [p.title, cat.title, coll.title, ...p.sizes.map((s) => s.size)].join(' ').toLowerCase(),
  });
})));
const byId = new Map(PRODUCTS.map((p) => [p.id, p]));

/* ---------- State ---------- */
const state = { coll: 'all', cat: 'all', q: '', sort: 'featured' };
const els = {
  tabs: document.getElementById('tabs'), chips: document.getElementById('chips'), results: document.getElementById('results'),
  empty: document.getElementById('empty'), search: document.getElementById('search'), sort: document.getElementById('sort'), bar: document.getElementById('catBar'),
};
document.getElementById('statPieces').textContent = PRODUCTS.length;
document.getElementById('statCollections').textContent = CATALOG.length;

/* ---------- Smooth scroll ---------- */
const lenis = new Lenis({ lerp: 0.1 });
gsap.ticker.add((t) => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);
const scrollToResults = () => {
  const y = els.results.getBoundingClientRect().top + scrollY - els.bar.offsetHeight + 1;
  if (scrollY > y) lenis.scrollTo(y, { duration: 1.1 });
};

/* ---------- Tabs + chips ---------- */
function renderTabs() {
  const tabs = [{ key: 'all', title: 'All', n: PRODUCTS.length }, ...CATALOG.map((c) => ({ key: c.key, title: c.title.replace(/ Collection$/, ''), n: c.categories.reduce((a, k) => a + k.products.length, 0) }))];
  els.tabs.innerHTML = tabs.map((t) => `<button class="tab ${state.coll === t.key ? 'is-active' : ''}" role="tab" aria-selected="${state.coll === t.key}" data-coll="${t.key}">${esc(t.title)}<sup>${t.n}</sup></button>`).join('');
}
function renderChips() {
  if (state.coll === 'all') { els.chips.innerHTML = ''; return; }
  const coll = CATALOG.find((c) => c.key === state.coll);
  els.chips.innerHTML = [`<button class="chip ${state.cat === 'all' ? 'is-active' : ''}" data-cat="all">All ${esc(coll.title.replace(/ Collection$/, ''))}</button>`,
    ...coll.categories.map((k, i) => `<button class="chip ${state.cat === i ? 'is-active' : ''}" data-cat="${i}">${esc(k.title)}</button>`)].join('');
}
els.tabs.addEventListener('click', (e) => {
  const b = e.target.closest('[data-coll]'); if (!b) return;
  state.coll = b.dataset.coll; state.cat = 'all';
  history.replaceState(null, '', state.coll === 'all' ? location.pathname : '#' + state.coll);
  update(true);
});
els.chips.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cat]'); if (!b) return;
  state.cat = b.dataset.cat === 'all' ? 'all' : +b.dataset.cat;
  update(true);
});
let qTimer;
els.search.addEventListener('input', () => { clearTimeout(qTimer); qTimer = setTimeout(() => { state.q = els.search.value.trim().toLowerCase(); update(false); }, 160); });
els.sort.addEventListener('change', () => { state.sort = els.sort.value; update(true); });

/* ---------- Cards ---------- */
function card(p, tag) {
  const shown = p.sizes.slice(0, 3);
  const more = p.sizes.length - shown.length;
  return `<button class="card" data-id="${esc(p.id)}" data-cursor="View">
    <div class="card__media">${tag ? `<span class="card__tag">${esc(tag)}</span>` : ''}
      ${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.title)} rug" loading="lazy" decoding="async">` : ''}</div>
    ${p.code ? `<p class="card__code">${esc(p.code)}</p>` : ''}
    <h4 class="card__name">${esc(p.name)}</h4>
    <ul class="card__prices">${shown.map((s) => `<li><span>${esc(s.size)}</span><span>${price(s.price)}</span></li>`).join('')}</ul>
    <span class="card__more">${more > 0 ? `+${more} more sizes · ` : ''}Details &amp; order →</span>
  </button>`;
}
const range = (list) => {
  const v = list.map((p) => p.min).filter(Number.isFinite);
  if (!v.length) return '';
  const lo = Math.min(...v), hi = Math.max(...list.flatMap((p) => p.sizes.map((s) => s.price)).filter((x) => typeof x === 'number'));
  return lo === hi ? price(lo) : `${price(lo)} – ${price(hi)}`;
};

/* ---------- Render ---------- */
function filtered() {
  return PRODUCTS.filter((p) =>
    (state.coll === 'all' || p.coll.key === state.coll) &&
    (state.cat === 'all' || p.ci === state.cat) &&
    (!state.q || state.q.split(/\s+/).every((w) => p.haystack.includes(w))));
}

function render() {
  const list = filtered();
  els.empty.hidden = list.length > 0;
  let html = '';
  if (state.sort !== 'featured') {
    const sorted = [...list].sort((a, b) => (state.sort === 'asc' ? a.min - b.min : b.min - a.min) || a.order - b.order);
    html = `<div class="cat-block"><div class="cat-block__head"><h3 class="cat-block__title">${sorted.length} rugs<small>${state.sort === 'asc' ? 'LOWEST PRICE FIRST' : 'HIGHEST PRICE FIRST'}</small></h3></div>
      <div class="grid">${sorted.map((p) => card(p, p.coll.title.replace(/ Collection$/, '') + ' · ' + p.cat.title)).join('')}</div></div>`;
  } else {
    CATALOG.forEach((coll) => {
      const inColl = list.filter((p) => p.coll === coll);
      if (!inColl.length) return;
      const [first, ...rest] = coll.title.split(' ');
      html += `<section class="coll-block" id="c-${coll.key}">
        <header class="coll-head">
          <h2 class="coll-head__name">${esc(first)}${rest.length ? `<em>${esc(rest.join(' '))}</em>` : ''}</h2>
          <div><p class="coll-head__meta">${inColl.length} pieces · ${range(inColl)}</p><p class="coll-head__desc">${esc(coll.description)}</p></div>
        </header>`;
      coll.categories.forEach((cat) => {
        const items = inColl.filter((p) => p.cat === cat);
        if (!items.length) return;
        html += `<div class="cat-block"><div class="cat-block__head">
            <h3 class="cat-block__title">${esc(cat.title)}<small>${items.length} ${items.length === 1 ? 'PIECE' : 'PIECES'}</small></h3>
            ${cat.specs.length ? `<div class="cat-block__specs">${cat.specs.map((s) => `<span>${esc(s)}</span>`).join('')}</div>` : ''}
          </div><div class="grid">${items.map((p) => card(p)).join('')}</div></div>`;
      });
      html += '</section>';
    });
  }
  els.results.innerHTML = html;
  revealCards();
}

function update(scroll) {
  renderTabs(); renderChips(); render();
  if (scroll) scrollToResults();
}

/* image fade-in + card reveal */
els.results.addEventListener('load', (e) => { if (e.target.tagName === 'IMG') e.target.classList.add('is-loaded'); }, true);
let io;
function revealCards() {
  els.results.querySelectorAll('.card__media img').forEach((img) => img.complete && img.naturalWidth && img.classList.add('is-loaded'));
  io && io.disconnect();
  io = new IntersectionObserver((entries) => {
    const show = entries.filter((en) => en.isIntersecting).map((en) => en.target);
    if (show.length) gsap.to(show, { y: 0, opacity: 1, duration: 1.1, ease: 'expo.out', stagger: 0.06 });
    show.forEach((el) => io.unobserve(el));
  }, { rootMargin: '0px 0px -8% 0px' });
  els.results.querySelectorAll('.card').forEach((c) => { gsap.set(c, { y: 40, opacity: 0 }); io.observe(c); });
}

/* ---------- Product modal ---------- */
const pm = {
  root: document.getElementById('pm'), img: document.getElementById('pmImg'), crumb: document.getElementById('pmCrumb'), title: document.getElementById('pmTitle'),
  price: document.getElementById('pmPrice'), sizes: document.getElementById('pmSizes'), desc: document.getElementById('pmDesc'), specs: document.getElementById('pmSpecs'),
  wa: document.getElementById('pmWa'), shopee: document.getElementById('pmShopee'), tokopedia: document.getElementById('pmTokopedia'), tiktok: document.getElementById('pmTiktok'),
};
let current = null;
let lastFocus = null;

function selectSize(i) {
  const p = current; const s = p.sizes[i];
  pm.sizes.querySelectorAll('.pm__size').forEach((b, j) => { b.classList.toggle('is-active', j === i); b.setAttribute('aria-checked', j === i); });
  pm.price.textContent = price(s.price);
  const src = s.image || p.image;
  if (src && !pm.img.src.endsWith(src)) { pm.img.style.opacity = 0; pm.img.onload = () => (pm.img.style.opacity = 1); pm.img.src = src; }
  [['shopee', s.shopee], ['tokopedia', s.tokopedia], ['tiktok', s.tiktok]].forEach(([k, url]) => { pm[k].hidden = !url; if (url) pm[k].href = url; });
  const msg = `Halo Royal Rugs, saya mau pesan:\n${p.title} (${p.coll.title} · ${p.cat.title})\nUkuran: ${s.size}\nHarga: ${price(s.price)}\n\nApakah stok tersedia?`;
  pm.wa.href = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(msg)}`;
}

function openProduct(id) {
  const p = byId.get(id); if (!p) return;
  current = p; lastFocus = document.activeElement;
  pm.crumb.textContent = `${p.coll.title} · ${p.cat.title}`;
  pm.title.innerHTML = `${p.code ? `<em>${esc(p.code)}</em>` : ''}${esc(p.name)}`;
  pm.img.alt = `${p.title} rug`;
  pm.desc.textContent = p.description || p.cat.description || '';
  pm.specs.innerHTML = p.cat.specs.map((s) => `<li>${esc(s)}</li>`).join('');
  pm.sizes.innerHTML = p.sizes.map((s, i) => `<button class="pm__size" role="radio" data-i="${i}"><b>${esc(s.size)}</b><span>${price(s.price)}</span></button>`).join('');
  pm.img.removeAttribute('src');
  selectSize(0);
  pm.root.classList.add('is-open'); pm.root.setAttribute('aria-hidden', 'false');
  lenis.stop();
  history.replaceState(null, '', '#item-' + p.id);
  setTimeout(() => pm.root.querySelector('.pm__close').focus(), 50);
}
function closeProduct() {
  if (!current) return;
  pm.root.classList.remove('is-open'); pm.root.setAttribute('aria-hidden', 'true');
  current = null; lenis.start();
  history.replaceState(null, '', state.coll === 'all' ? location.pathname : '#' + state.coll);
  lastFocus && lastFocus.focus({ preventScroll: true });
}
pm.sizes.addEventListener('click', (e) => { const b = e.target.closest('.pm__size'); if (b) selectSize(+b.dataset.i); });
pm.root.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeProduct(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeProduct(); });
els.results.addEventListener('click', (e) => { const c = e.target.closest('.card'); if (c) openProduct(c.dataset.id); });

/* ---------- Cursor ---------- */
if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  document.body.classList.add('has-cursor');
  const cursor = document.querySelector('.cursor'), dot = cursor.querySelector('.cursor__dot'), ring = cursor.querySelector('.cursor__ring'), label = cursor.querySelector('.cursor__label');
  const m = { x: innerWidth / 2, y: innerHeight / 2 }, r = { ...m };
  addEventListener('pointermove', (e) => { m.x = e.clientX; m.y = e.clientY; document.body.classList.add('cursor-ready'); });
  gsap.ticker.add(() => {
    r.x += (m.x - r.x) * 0.16; r.y += (m.y - r.y) * 0.16;
    dot.style.transform = `translate(${m.x}px, ${m.y}px) translate(-50%, -50%)`;
    ring.style.transform = `translate(${r.x}px, ${r.y}px) translate(-50%, -50%)`;
  });
  document.addEventListener('pointerover', (e) => {
    const t = e.target.closest('a, button, select, input, [data-cursor]');
    cursor.classList.toggle('is-hover', !!t);
    const lab = t && t.dataset.cursor;
    cursor.classList.toggle('is-label', !!lab);
    if (lab) label.textContent = lab;
  });
}

/* ---------- Init (supports #spring and #item-<id>) ---------- */
gsap.from('.cat-hero > *', { y: 40, opacity: 0, duration: 1.4, ease: 'expo.out', stagger: 0.12, delay: 0.1 });
const hash = decodeURIComponent(location.hash.slice(1));
if (hash.startsWith('item-') && byId.has(hash.slice(5))) {
  const p = byId.get(hash.slice(5)); state.coll = p.coll.key;
  update(false); openProduct(p.id);
} else {
  if (CATALOG.some((c) => c.key === hash)) state.coll = hash;
  update(false);
  if (state.coll !== 'all') setTimeout(scrollToResults, 400);
}
