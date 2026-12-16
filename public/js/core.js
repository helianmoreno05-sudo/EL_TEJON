/* EL TEJÓN 2 — núcleo: utilidades, estado, API, ilustraciones, carrito, favoritos */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $('#app');
const money = n => '$' + Number(n).toLocaleString('es-CO', { maximumFractionDigits: 0 }) + ' COP';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fdate = d => new Date(String(d).replace(' ', 'T') + 'Z').toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const vkey = (color, size) => `${color}|${size}`;

const state = {
  user: null, token: store.get('tj2_token', null), cart: store.get('tj2_cart', []), meta: null,
  wish: new Set(store.get('tj2_wish', [])), coupon: null,
};
const S = () => state.meta?.settings || {};
const can = perm => !!state.user && (state.user.perms || []).some(p => p === '*' || p === perm);

async function api(path, opts = {}) {
  if (typeof DEMO !== 'undefined' && DEMO) return demoApi(path, opts); // GitHub Pages: API dentro del navegador
  const res = await fetch('/api' + path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(state.token ? { Authorization: 'Bearer ' + state.token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Error de servidor');
  return data;
}
async function loadMeta(force) { if (!state.meta || force) state.meta = await api('/meta'); applySettings(); return state.meta; }

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2800);
}
function openModal(html) { $('#modalBody').innerHTML = html; $('#modal').hidden = false; }
function closeModal() { $('#modal').hidden = true; }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

// ---------- Ilustraciones de prendas ----------
function shade(hex, amt) {
  let c = hex.replace('#', ''); if (c.length === 3) c = c.split('').map(x => x + x).join('');
  const n = parseInt(c, 16), f = v => Math.max(0, Math.min(255, v + amt));
  return '#' + ((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0');
}
function garmentSVG(type, hex = '#151515') {
  const d = shade(hex, -40), st = `fill="${hex}" stroke="${d}" stroke-width="3" stroke-linejoin="round"`;
  const badge = (x, y) => `<g transform="translate(${x} ${y})"><circle r="11" fill="#fff" stroke="#111" stroke-width="2"/><rect x="-9" y="-3" width="18" height="6" fill="#111"/><circle r="3" fill="#ff5a1f"/></g>`;
  const G = {
    camiseta: `<path ${st} d="M60 30 L85 22 Q100 36 115 22 L140 30 L176 60 L156 84 L140 73 L140 180 L60 180 L60 73 L44 84 L24 60 Z"/><path d="M85 22 Q100 36 115 22" fill="none" stroke="${d}" stroke-width="5"/>${badge(118, 62)}`,
    sudadera: `<path ${st} d="M62 42 L82 32 Q100 52 118 32 L138 42 L170 72 L184 162 L162 166 L148 94 L146 180 L54 180 L52 94 L38 166 L16 162 L30 72 Z"/><path ${st} d="M82 32 Q100 2 118 32 Q100 54 82 32 Z"/><path ${st} d="M72 130 L128 130 L136 162 L64 162 Z"/><path d="M94 50 L92 80 M106 50 L108 80" stroke="#fff" stroke-width="2"/>${badge(100, 104)}`,
    chaqueta: `<path ${st} d="M62 36 L84 28 L100 44 L116 28 L138 36 L170 70 L184 162 L162 166 L148 94 L146 180 L54 180 L52 94 L38 166 L16 162 L30 70 Z"/><path d="M100 44 L100 180" stroke="${d}" stroke-width="3"/><path d="M84 28 L94 56 L100 44 M116 28 L106 56 L100 44" fill="${d}"/><path d="M60 172 L140 172" stroke="${d}" stroke-width="6"/>`,
    pantalon: `<path ${st} d="M58 20 L142 20 L152 182 L110 182 L100 72 L90 182 L48 182 Z"/><path d="M58 32 L142 32" stroke="${d}" stroke-width="4"/><path d="M66 34 Q76 54 92 40 M134 34 Q124 54 108 40" fill="none" stroke="${d}" stroke-width="2"/>`,
    short: `<path ${st} d="M52 48 L148 48 L160 134 L108 140 L100 92 L92 140 L40 134 Z"/><path d="M52 60 L148 60" stroke="${d}" stroke-width="4"/>`,
    vestido: `<path ${st} d="M78 18 L88 18 L92 50 L108 50 L112 18 L122 18 L126 62 Q132 80 120 92 L162 182 L38 182 L80 92 Q68 80 74 62 Z"/><path d="M80 92 Q100 100 120 92" fill="none" stroke="${d}" stroke-width="3"/>`,
    gorra: `<path ${st} d="M44 122 Q44 52 100 52 Q156 52 156 122 Z"/><path ${st} d="M40 120 Q100 110 186 130 Q176 146 100 138 Q60 134 40 130 Z"/><circle cx="100" cy="52" r="5" fill="${d}"/>${badge(76, 94)}`,
  };
  return `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">${G[type] || G.camiseta}</svg>`;
}
const tint = hex => `background:color-mix(in srgb, ${hex} 16%, #fff)`;
// Prioridad: foto del color > foto general > ilustración
function productVisual(p, hex, img) {
  hex = hex || p.colors?.[0]?.hex || '#151515';
  const src = img || p.image;
  return src ? `<img class="photo" src="${esc(src)}" alt="${esc(p.name)}" loading="lazy">` : garmentSVG(p.type, hex);
}
const TYPES = { camiseta: 'Playera', sudadera: 'Sudadera', chaqueta: 'Chamarra', pantalon: 'Pantalón', short: 'Short', vestido: 'Vestido', gorra: 'Gorra' };
const stars = (n, size = 14) => `<span class="stars" style="font-size:${size}px" aria-label="${n} de 5 estrellas">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= Math.round(n) ? 'on' : ''}">★</i>`).join('')}</span>`;

// ---------- Carrito ----------
const saveCart = () => { store.set('tj2_cart', state.cart); updateHeader(); };
const cartQty = () => state.cart.reduce((a, b) => a + b.qty, 0);
const cartSubtotal = () => state.cart.reduce((a, b) => a + b.price * b.qty, 0);
function addToCart(p, size, color, qty) {
  const avail = p.variants[vkey(color.name, size)] || 0;
  const key = `${p.id}|${size}|${color.name}`, ex = state.cart.find(i => i.key === key);
  if ((ex?.qty || 0) + qty > avail) return toast(avail ? `Solo hay ${avail} ${avail === 1 ? 'disponible' : 'disponibles'} en ${color.name} talla ${size}` : 'Esa combinación está agotada');
  if (ex) ex.qty += qty;
  else state.cart.push({ key, id: p.id, name: p.name, type: p.type, image: color.image || p.image, price: p.price, size, color: color.name, hex: color.hex, qty, stock: avail });
  saveCart(); toast(`✔ ${p.name} (${size}, ${color.name}) agregado al carrito`);
}
function totals() {
  const M = state.meta || { shippingFreeFrom: 350000, shippingCost: 12000 };
  const sub = cartSubtotal(), disc = Math.min(sub, state.coupon?.discount || 0), after = sub - disc;
  const ship = after >= M.shippingFreeFrom ? 0 : M.shippingCost;
  return { sub, disc, ship, total: after + ship, falta: M.shippingFreeFrom - after, free: M.shippingFreeFrom };
}
async function refreshCoupon() {
  if (!state.coupon) return;
  try { state.coupon = await api(`/coupons/check?code=${encodeURIComponent(state.coupon.code)}&subtotal=${cartSubtotal()}`); }
  catch (e) { toast('Cupón retirado: ' + e.message); state.coupon = null; }
}

// ---------- Favoritos ----------
const saveWish = () => { store.set('tj2_wish', [...state.wish]); updateHeader(); };
async function toggleWish(id) {
  id = Number(id);
  const on = !state.wish.has(id);
  on ? state.wish.add(id) : state.wish.delete(id); saveWish();
  $$(`[data-wish="${id}"]`).forEach(b => b.classList.toggle('on', on));
  toast(on ? '❤️ Guardado en favoritos' : 'Quitado de favoritos');
  if (state.user) api('/wishlist/' + id, { method: on ? 'POST' : 'DELETE' }).catch(() => {});
}
async function syncWish() {
  if (!state.user) return;
  const server = await api('/wishlist').catch(() => []);
  for (const id of state.wish) if (!server.includes(id)) api('/wishlist/' + id, { method: 'POST' }).catch(() => {});
  server.forEach(id => state.wish.add(id)); saveWish();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-wish]'); if (!b) return;
  e.preventDefault(); e.stopPropagation(); toggleWish(b.dataset.wish);
});

// ---------- Cabecera, ajustes y WhatsApp ----------
function waLink(text) {
  const n = (S().whatsapp || '').replace(/\D/g, '');
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text || S().whatsapp_msg || '')}` : '';
}
function applySettings() {
  const s = S();
  if (s.topbar) $('#topbar').textContent = s.topbar;
  const wa = waLink();
  [$('#waFloat'), $('#footWa')].forEach(a => { a.href = wa || '#'; a.onclick = wa ? null : e => { e.preventDefault(); toast('Configura el número de WhatsApp en Admin → Ajustes'); }; });
  $('#socials').innerHTML = [s.instagram && `<a href="${esc(s.instagram)}" target="_blank" rel="noopener">Instagram</a>`, s.facebook && `<a href="${esc(s.facebook)}" target="_blank" rel="noopener">Facebook</a>`].filter(Boolean).join(' · ');
}
function updateHeader() {
  $('#cartCount').textContent = cartQty();
  $('#wishCount').textContent = state.wish.size;
  const u = state.user;
  $('#userLabel').textContent = u ? (u.role !== 'cliente' ? 'Panel' : u.name.split(' ')[0]) : 'Entrar';
  $('#userBtn').href = u ? (u.role !== 'cliente' ? '#/admin' : '#/cuenta') : '#/login';
}
async function setSession(r) {
  state.token = r.token; state.user = r.user; store.set('tj2_token', r.token);
  await syncWish(); updateHeader();
}
async function logout() {
  try { await api('/auth/logout', { method: 'POST' }); } catch {}
  state.token = null; state.user = null; store.set('tj2_token', null); updateHeader(); location.hash = '#/'; toast('Sesión cerrada');
}

// Reduce una foto a máx. 1200 px y la sube al servidor; devuelve la URL
function uploadImage(file) {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = async () => {
      const k = Math.min(1, 1200 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      try { ok((await api('/upload', { method: 'POST', body: { data: c.toDataURL('image/jpeg', 0.85) } })).url); } catch (e) { fail(e); }
    };
    img.onerror = () => fail(new Error('No se pudo leer la imagen'));
    img.src = URL.createObjectURL(file);
  });
}
