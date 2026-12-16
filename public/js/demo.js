/* EL TEJÓN — modo demostración.
   En GitHub Pages no hay servidor, así que esta copia del API corre en el navegador y guarda
   todo en localStorage (solo en el equipo de quien la abre). Arranca con catalogo.json.
   Se activa sola en *.github.io, al abrir el archivo directamente o con ?demo en la dirección. */
const DEMO = location.hostname.endsWith('github.io') || location.protocol === 'file:' || new URLSearchParams(location.search).has('demo');
const DEMO_KEY = 'tj2_demo_db';
const DEMO_USERS = {
  admin: { name: 'Admin Demo', email: 'admin@demo.eltejon', password: 'demo-tejon', role: 'admin' },
  cliente: { name: 'Cliente Demo', email: 'cliente@demo.eltejon', password: 'demo-tejon', role: 'cliente' },
};
const DEMO_ROLES = { admin: ['*'], ventas: ['orders', 'stats', 'coupons', 'emails', 'customers'], inventario: ['products', 'reviews', 'stats'], cliente: [] };
const DEMO_STATUS = { pendiente: 'recibido y en espera de pago', pagado: 'pagado y en preparación', enviado: 'en camino 🚚', entregado: 'entregado 🎉', cancelado: 'cancelado' };
let demoDb = null;

const dNow = (offsetMs = 0) => new Date(Date.now() - offsetMs).toISOString().slice(0, 19).replace('T', ' ');
const dRel = v => typeof v === 'string' && v.startsWith('/img/') ? v.slice(1) : v; // rutas relativas para GitHub Pages
const dSave = () => { try { localStorage.setItem(DEMO_KEY, JSON.stringify(demoDb)); } catch { toast('El navegador no tiene espacio para guardar más en la demo'); } };
const dId = t => (demoDb.seq[t] = (demoDb.seq[t] || 0) + 1);
const dErr = (msg, code = 400) => Object.assign(new Error(msg), { code });

let demoReady = null;
const demoInit = () => (demoReady ||= demoLoad());
async function demoLoad() {
  demoDb = JSON.parse(localStorage.getItem(DEMO_KEY) || 'null');
  if (demoDb) return;
  let res = await fetch('../catalogo.json').catch(() => null);
  if (!res?.ok) res = await fetch('catalogo.json');
  const seed = await res.json();
  demoDb = { seq: {}, users: [], products: [], orders: [], reviews: [], wishlist: [], coupons: [], emails: [], sessions: {}, settings: {} };
  for (const [k, v] of Object.entries(seed.settings)) demoDb.settings[k] = dRel(v);
  for (const u of Object.values(DEMO_USERS)) demoDb.users.push({ id: dId('users'), phone: '', addresses: [], created_at: dNow(40 * 864e5), ...u });
  for (const p of seed.products) demoDb.products.push({
    ...p, id: dId('products'), image: dRel(p.image), gallery: (p.gallery || []).map(dRel), active: true, featured: !!p.featured,
    colors: p.colors.map(c => ({ ...c, image: dRel(c.image) })), stock: Object.values(p.variants).reduce((a, b) => a + b, 0), created_at: dNow(),
  });
  for (const c of seed.coupons) demoDb.coupons.push({ uses: 0, max_uses: 0, expires: '', active: 1, ...c, id: dId('coupons') });
  // Pedidos de ejemplo para que el panel tenga gráficas
  const cli = demoDb.users.find(u => u.role === 'cliente');
  const addr = { name: cli.name, street: 'Calle 11 # 10-20', city: 'Sogamoso', state: 'Boyacá', zip: '152210', phone: '3000000000' };
  [[26, 0, 'M', 1, 'entregado'], [19, 1, 'L', 1, 'entregado'], [12, 4, 'M', 1, 'enviado'], [6, 0, 'S', 1, 'pagado'], [2, 5, 'L', 1, 'pendiente']].forEach(([days, pi, size, qty, status]) => {
    const p = demoDb.products[pi], c = p.colors[0];
    const sub = p.price * qty, ship = sub >= Number(demoDb.settings.free_from) ? 0 : Number(demoDb.settings.shipping_cost);
    demoDb.orders.push({ id: dId('orders'), user_id: cli.id, items: [{ id: p.id, name: p.name, type: p.type, image: c.image || p.image, price: p.price, size, color: c.name, hex: c.hex, qty }],
      subtotal: sub, shipping: ship, total: sub + ship, status, payment_method: status === 'pendiente' ? 'transferencia' : 'tarjeta', address: addr, coupon: '', discount: 0,
      tracking: ['enviado', 'entregado'].includes(status) ? 'SERV' + (100000 + days) : '', created_at: dNow(days * 864e5) });
  });
  dSave();
}
function demoReset() { localStorage.removeItem(DEMO_KEY); localStorage.removeItem('tj2_token'); localStorage.removeItem('tj2_cart'); localStorage.removeItem('tj2_wish'); location.hash = '#/'; location.reload(); }
async function demoLoginAs(role) {
  const u = DEMO_USERS[role];
  await setSession(await api('/auth/login', { method: 'POST', body: { email: u.email, password: u.password } }));
  toast(`Entraste como ${role === 'admin' ? 'administrador' : 'cliente'} (demo)`);
  location.hash = role === 'admin' ? '#/admin' : '#/cuenta';
}

function dRatings() {
  const r = {};
  for (const v of demoDb.reviews) { r[v.product_id] ||= { sum: 0, n: 0 }; r[v.product_id].sum += v.rating; r[v.product_id].n++; }
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { avg: Math.round(v.sum / v.n * 10) / 10, n: v.n }]));
}
const dProduct = (p, rt = dRatings()) => p && JSON.parse(JSON.stringify({ ...p, rating: rt[p.id] || { avg: 0, n: 0 } }));
const dPublicUser = u => u && ({ id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone, addresses: u.addresses || [], perms: DEMO_ROLES[u.role] || [] });
const dCan = (u, perm) => !!u && (DEMO_ROLES[u.role] || []).some(p => p === '*' || p === perm);
const dSession = uid => { const t = Math.random().toString(36).slice(2) + Date.now().toString(36); demoDb.sessions[t] = uid; return t; };
const dEmail = (to, subject, body) => demoDb.emails.unshift({ id: dId('emails'), to_email: to, subject, status: 'demo', created_at: dNow(),
  html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;border:3px solid #121212;border-radius:14px;overflow:hidden"><div style="background:#121212;color:#ffd23f;padding:18px 22px;font-size:22px;font-weight:800">EL TEJÓN</div><div style="padding:22px;color:#121212">${body}</div></div>` });
const dOrderEmail = o => { const u = demoDb.users.find(x => x.id === o.user_id); if (u) dEmail(u.email, `Pedido #${o.id}: ${DEMO_STATUS[o.status]}`, `<h2>Pedido #${o.id}</h2><p>Tu pedido está <b>${DEMO_STATUS[o.status]}</b>. Total: <b>${money(o.total)}</b></p>${o.tracking ? `<p>Guía: <b>${esc(o.tracking)}</b></p>` : ''}`); };
function dCoupon(code, subtotal) {
  if (!code) return { code: '', discount: 0 };
  const c = demoDb.coupons.find(x => x.code.toLowerCase() === String(code).trim().toLowerCase());
  if (!c || !c.active) throw dErr('El cupón no existe o ya no está activo');
  if (c.expires && new Date(c.expires + 'T23:59:59') < new Date()) throw dErr('El cupón ya expiró');
  if (c.max_uses && c.uses >= c.max_uses) throw dErr('El cupón ya alcanzó su límite de usos');
  if (subtotal < c.min_total) throw dErr(`Este cupón aplica en compras desde ${money(c.min_total)}`);
  const discount = Math.min(subtotal, c.type === 'percent' ? Math.round(subtotal * c.value) / 100 : c.value);
  return { code: c.code, discount, label: c.type === 'percent' ? `${c.value}% de descuento` : `${money(c.value)} de descuento` };
}
function dProductFields(b, old = {}) {
  const sizes = Array.isArray(b.sizes) ? b.sizes.map(String) : [];
  const colors = Array.isArray(b.colors) ? b.colors.map(c => ({ name: String(c.name), hex: String(c.hex), ...(c.image ? { image: String(c.image) } : {}) })) : [];
  if (!b.name || !b.category || !(Number(b.price) > 0)) throw dErr('Nombre, categoría y precio son obligatorios');
  if (!sizes.length || !colors.length) throw dErr('Agrega al menos una talla y un color');
  const variants = {};
  for (const c of colors) for (const s of sizes) variants[vkey(c.name, s)] = Math.max(0, parseInt(b.variants?.[vkey(c.name, s)]) || 0);
  return { ...old, name: String(b.name), description: String(b.description || ''), category: String(b.category), gender: String(b.gender || 'Unisex'), type: String(b.type || 'camiseta'),
    price: Number(b.price), old_price: b.old_price ? Number(b.old_price) : null, sizes, colors, variants, stock: Object.values(variants).reduce((a, x) => a + x, 0),
    image: String(b.image || ''), material: String(b.material || ''), care: String(b.care || ''), featured: !!b.featured, active: b.active !== false, gallery: Array.isArray(b.gallery) ? b.gallery.map(String).slice(0, 12) : [] };
}
function dRestock(o) {
  for (const it of o.items) { const p = demoDb.products.find(x => x.id === it.id); if (!p) continue; const k = vkey(it.color, it.size); p.variants[k] = (p.variants[k] || 0) + it.qty; p.stock += it.qty; }
  if (o.coupon) { const c = demoDb.coupons.find(x => x.code === o.coupon); if (c) c.uses = Math.max(0, c.uses - 1); }
}

async function demoApi(path, opts = {}) {
  if (!demoDb) await demoInit();
  const m = opts.method || 'GET', url = new URL(path, 'http://demo'), p = url.pathname, q = url.searchParams, b = opts.body || {};
  const user = demoDb.users.find(u => u.id === demoDb.sessions[state.token]) || null;
  const needUser = () => { if (!user) throw dErr('Inicia sesión para continuar', 401); };
  const need = perm => { needUser(); if (!dCan(user, perm)) throw dErr('No tienes permiso para esta sección', 403); };
  const out = r => { dSave(); return JSON.parse(JSON.stringify(r)); };
  let mt;

  if (p === '/auth/register' && m === 'POST') {
    if (!b.name || !/^\S+@\S+\.\S+$/.test(b.email || '') || (b.password || '').length < 6) throw dErr('Nombre, correo válido y contraseña (mín. 6) son obligatorios');
    if (demoDb.users.some(u => u.email === b.email.toLowerCase())) throw dErr('Ese correo ya está registrado', 409);
    const u = { id: dId('users'), name: b.name, email: b.email.toLowerCase(), password: b.password, role: 'cliente', phone: b.phone || '', addresses: [], created_at: dNow() };
    demoDb.users.push(u); dEmail(u.email, '¡Bienvenido a la manada! 🦡', `<h2>¡Hola, ${esc(u.name.split(' ')[0])}!</h2><p>Usa el cupón <b>TEJON10</b> en tu primera compra.</p>`);
    return out({ token: dSession(u.id), user: dPublicUser(u) });
  }
  if (p === '/auth/login' && m === 'POST') {
    const u = demoDb.users.find(x => x.email === String(b.email || '').toLowerCase());
    if (!u || u.password !== String(b.password || '')) throw dErr('Correo o contraseña incorrectos. En la demo usa los botones "Entrar como admin" o "Entrar como cliente".', 401);
    return out({ token: dSession(u.id), user: dPublicUser(u) });
  }
  if (p === '/auth/me') { needUser(); return out({ user: dPublicUser(user) }); }
  if (p === '/auth/logout') { delete demoDb.sessions[state.token]; return out({ ok: true }); }
  if (p === '/auth/forgot') return out({ ok: true });
  if (p === '/auth/reset') throw dErr('En la demo no se puede cambiar la contraseña por correo');
  if (p === '/me' && m === 'PUT') {
    needUser();
    if (b.new_password) { if (user.password !== String(b.current_password || '')) throw dErr('La contraseña actual no es correcta'); if (b.new_password.length < 6) throw dErr('La nueva contraseña debe tener al menos 6 caracteres'); user.password = b.new_password; }
    if (Array.isArray(b.addresses)) user.addresses = b.addresses.slice(0, 10);
    user.name = String(b.name || user.name); user.phone = String(b.phone ?? user.phone);
    return out({ user: dPublicUser(user) });
  }

  if (p === '/meta') {
    const cats = new Set(), gens = new Set(), sizes = new Set(), colors = new Map();
    for (const r of demoDb.products.filter(x => x.active)) { cats.add(r.category); gens.add(r.gender); r.sizes.forEach(s => sizes.add(s)); r.colors.forEach(c => colors.set(c.name, { name: c.name, hex: c.hex })); }
    const s = demoDb.settings;
    return out({ categories: [...cats], genders: [...gens], sizes: [...sizes], colors: [...colors.values()], settings: s, shippingCost: Number(s.shipping_cost), shippingFreeFrom: Number(s.free_from),
      statuses: Object.keys(DEMO_STATUS), payments: { mercadopago: false }, emailLive: false, demo: true });
  }
  if (p === '/products' && m === 'GET') {
    const rt = dRatings(), all = q.get('all') === '1' && dCan(user, 'products');
    let list = demoDb.products.filter(x => all || x.active).sort((a, b) => b.id - a.id).map(x => dProduct(x, rt));
    const s = (q.get('q') || '').toLowerCase().trim();
    if (s) list = list.filter(x => (x.name + ' ' + x.description + ' ' + x.category).toLowerCase().includes(s));
    const multi = k => (q.get(k) || '').split(',').filter(Boolean);
    const cats = multi('category'), gens = multi('gender'), sizes = multi('size'), cols = multi('color'), ids = multi('ids').map(Number);
    if (q.has('ids')) list = list.filter(x => ids.includes(x.id));
    if (cats.length) list = list.filter(x => cats.includes(x.category));
    if (gens.length) list = list.filter(x => gens.includes(x.gender) || (x.gender === 'Unisex' && gens.some(g => g === 'Hombre' || g === 'Mujer')));
    if (sizes.length || cols.length) list = list.filter(x => Object.entries(x.variants).some(([k, n]) => { const [c, sz] = k.split('|'); return n > 0 && (!sizes.length || sizes.includes(sz)) && (!cols.length || cols.includes(c)); }));
    if (q.get('min')) list = list.filter(x => x.price >= Number(q.get('min')));
    if (q.get('max')) list = list.filter(x => x.price <= Number(q.get('max')));
    if (q.get('sale') === '1') list = list.filter(x => x.old_price && x.old_price > x.price);
    if (q.get('featured') === '1') list = list.filter(x => x.featured);
    if (q.get('instock') === '1') list = list.filter(x => x.stock > 0);
    const sort = q.get('sort');
    if (sort === 'price_asc') list.sort((a, b) => a.price - b.price);
    if (sort === 'price_desc') list.sort((a, b) => b.price - a.price);
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'rating') list.sort((a, b) => b.rating.avg - a.rating.avg || b.rating.n - a.rating.n);
    return out(list);
  }
  if ((mt = p.match(/^\/products\/(\d+)$/))) {
    const id = Number(mt[1]), i = demoDb.products.findIndex(x => x.id === id);
    if (m === 'GET') { const pr = demoDb.products[i]; if (!pr || (!pr.active && !dCan(user, 'products'))) throw dErr('Producto no encontrado', 404); return out(dProduct(pr)); }
    need('products'); if (i < 0) throw dErr('Producto no encontrado', 404);
    if (m === 'PUT') { demoDb.products[i] = dProductFields(b, demoDb.products[i]); return out(dProduct(demoDb.products[i])); }
    if (m === 'DELETE') { demoDb.products.splice(i, 1); demoDb.reviews = demoDb.reviews.filter(r => r.product_id !== id); return out({ ok: true }); }
  }
  if (p === '/products' && m === 'POST') { need('products'); const pr = { ...dProductFields(b), id: dId('products'), created_at: dNow() }; demoDb.products.push(pr); return out(dProduct(pr)); }
  if (p === '/upload') { needUser(); if (user.role === 'cliente') throw dErr('Sin permiso', 403); if (!/^data:image\//.test(b.data || '')) throw dErr('Imagen no válida'); return out({ url: b.data }); }

  if ((mt = p.match(/^\/products\/(\d+)\/reviews$/))) {
    const id = Number(mt[1]);
    const bought = !!user && demoDb.orders.some(o => o.user_id === user.id && o.status !== 'cancelado' && o.items.some(i => i.id === id));
    if (m === 'GET') {
      const list = demoDb.reviews.filter(r => r.product_id === id).sort((a, b) => b.id - a.id).map(r => { const n = (demoDb.users.find(u => u.id === r.user_id)?.name || 'Cliente').split(' ');
        return { id: r.id, rating: r.rating, comment: r.comment, created_at: r.created_at, name: n[0] + (n[1] ? ' ' + n[1][0] + '.' : ''), mine: user?.id === r.user_id }; });
      return out({ reviews: list, canReview: bought, loggedIn: !!user });
    }
    needUser(); if (!bought) throw dErr('Solo puedes opinar sobre productos que compraste');
    const rating = Math.min(5, Math.max(1, parseInt(b.rating) || 0)), ex = demoDb.reviews.find(r => r.product_id === id && r.user_id === user.id);
    if (ex) Object.assign(ex, { rating, comment: String(b.comment || '').slice(0, 800), created_at: dNow() });
    else demoDb.reviews.push({ id: dId('reviews'), product_id: id, user_id: user.id, rating, comment: String(b.comment || '').slice(0, 800), created_at: dNow() });
    return out({ ok: true });
  }
  if (p === '/reviews') { need('reviews'); return out(demoDb.reviews.slice().reverse().map(r => ({ ...r, user_name: demoDb.users.find(u => u.id === r.user_id)?.name, product_name: demoDb.products.find(x => x.id === r.product_id)?.name }))); }
  if ((mt = p.match(/^\/reviews\/(\d+)$/)) && m === 'DELETE') {
    needUser(); const r = demoDb.reviews.find(x => x.id === Number(mt[1]));
    if (!r || (r.user_id !== user.id && !dCan(user, 'reviews'))) throw dErr('Sin permiso', 403);
    demoDb.reviews = demoDb.reviews.filter(x => x !== r); return out({ ok: true });
  }

  if (p === '/wishlist') { needUser(); return out(demoDb.wishlist.filter(w => w.user_id === user.id).map(w => w.product_id)); }
  if ((mt = p.match(/^\/wishlist\/(\d+)$/))) {
    needUser(); const id = Number(mt[1]);
    demoDb.wishlist = demoDb.wishlist.filter(w => !(w.user_id === user.id && w.product_id === id));
    if (m === 'POST') demoDb.wishlist.push({ user_id: user.id, product_id: id });
    return out({ ok: true });
  }

  if (p === '/coupons/check') return out(dCoupon(q.get('code'), Number(q.get('subtotal')) || 0));
  if (p === '/coupons' && m === 'GET') { need('coupons'); return out(demoDb.coupons.slice().reverse()); }
  if (p === '/coupons' && m === 'POST') {
    need('coupons'); const code = String(b.code || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!code || !(Number(b.value) > 0)) throw dErr('Código y valor son obligatorios');
    if (b.type === 'percent' && Number(b.value) > 100) throw dErr('El porcentaje no puede pasar de 100');
    if (demoDb.coupons.some(c => c.code === code)) throw dErr('Ya existe un cupón con ese código');
    demoDb.coupons.push({ id: dId('coupons'), code, type: b.type === 'fixed' ? 'fixed' : 'percent', value: Number(b.value), min_total: Number(b.min_total) || 0, max_uses: parseInt(b.max_uses) || 0, uses: 0, expires: String(b.expires || ''), active: 1 });
    return out({ ok: true });
  }
  if ((mt = p.match(/^\/coupons\/(\d+)$/))) {
    need('coupons'); const id = Number(mt[1]);
    if (m === 'PUT') { const c = demoDb.coupons.find(x => x.id === id); if (c) c.active = b.active ? 1 : 0; }
    if (m === 'DELETE') demoDb.coupons = demoDb.coupons.filter(x => x.id !== id);
    return out({ ok: true });
  }

  if (p === '/orders' && m === 'POST') {
    needUser(); const s = demoDb.settings;
    if (!Array.isArray(b.items) || !b.items.length) throw dErr('El carrito está vacío');
    const a = b.address || {};
    if (!a.name || !a.street || !a.city || !a.zip || !a.phone) throw dErr('Completa la dirección de envío');
    if (!['tarjeta', 'paypal', 'transferencia', 'oxxo', 'contraentrega'].includes(b.payment_method)) throw dErr('Método de pago inválido');
    const items = [], want = new Map(); let subtotal = 0;
    for (const it of b.items) {
      const pr = demoDb.products.find(x => x.id === Number(it.id) && x.active), qty = Math.max(1, parseInt(it.qty) || 1);
      if (!pr) throw dErr('Un producto ya no está disponible');
      const color = pr.colors.find(c => c.name === it.color);
      if (!pr.sizes.includes(it.size) || !color) throw dErr(`Talla o color no válido para ${pr.name}`);
      const k = `${pr.id}::${vkey(it.color, it.size)}`; want.set(k, (want.get(k) || 0) + qty);
      const avail = pr.variants[vkey(it.color, it.size)] || 0;
      if (want.get(k) > avail) throw dErr(avail ? `Solo quedan ${avail} de ${pr.name} en ${it.color} talla ${it.size}` : `${pr.name} en ${it.color} talla ${it.size} está agotado`);
      items.push({ id: pr.id, name: pr.name, type: pr.type, image: color.image || pr.image, price: pr.price, size: it.size, color: it.color, hex: color.hex, qty });
      subtotal += pr.price * qty;
    }
    const cp = dCoupon(b.coupon, subtotal), after = subtotal - cp.discount, shipping = after >= Number(s.free_from) ? 0 : Number(s.shipping_cost);
    for (const [k, n] of want) { const [pid, vk] = k.split('::'); const pr = demoDb.products.find(x => x.id === Number(pid)); pr.variants[vk] -= n; pr.stock -= n; }
    if (cp.code) demoDb.coupons.find(c => c.code === cp.code).uses++;
    const o = { id: dId('orders'), user_id: user.id, items, subtotal, shipping, total: after + shipping, status: ['tarjeta', 'paypal'].includes(b.payment_method) ? 'pagado' : 'pendiente',
      payment_method: b.payment_method, address: a, coupon: cp.code, discount: cp.discount, tracking: '', created_at: dNow() };
    demoDb.orders.push(o); dOrderEmail(o); return out(o);
  }
  if (p === '/orders' && m === 'GET') { need('orders'); return out(demoDb.orders.slice().reverse().map(o => { const u = demoDb.users.find(x => x.id === o.user_id) || {}; return { ...o, user_name: u.name, user_email: u.email }; })); }
  if (p === '/orders/mine') { needUser(); return out(demoDb.orders.filter(o => o.user_id === user.id).reverse()); }
  if ((mt = p.match(/^\/orders\/(\d+)\/status$/)) && m === 'PUT') {
    need('orders'); if (!DEMO_STATUS[b.status]) throw dErr('Estado inválido');
    const o = demoDb.orders.find(x => x.id === Number(mt[1])); if (!o) throw dErr('Pedido no encontrado', 404);
    if (o.status === 'cancelado' && b.status !== 'cancelado') throw dErr('Un pedido cancelado no se puede reactivar');
    if (b.status === 'cancelado' && o.status !== 'cancelado') dRestock(o);
    const changed = b.status !== o.status; o.status = b.status; o.tracking = String(b.tracking ?? o.tracking ?? '');
    if (changed) dOrderEmail(o); return out({ ok: true });
  }
  if ((mt = p.match(/^\/orders\/(\d+)\/cancel$/)) && m === 'POST') {
    needUser(); const o = demoDb.orders.find(x => x.id === Number(mt[1]));
    if (!o || (o.user_id !== user.id && !dCan(user, 'orders'))) throw dErr('Pedido no encontrado', 404);
    if (!['pendiente', 'pagado'].includes(o.status)) throw dErr('Este pedido ya no se puede cancelar');
    dRestock(o); o.status = 'cancelado'; dOrderEmail(o); return out({ ok: true });
  }

  if (p === '/users' && m === 'GET') {
    need('customers');
    return out(demoDb.users.slice().reverse().map(u => { const os = demoDb.orders.filter(o => o.user_id === u.id);
      return { id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone, created_at: u.created_at, orders: os.length, spent: os.filter(o => o.status !== 'cancelado').reduce((a, o) => a + o.total, 0) }; }));
  }
  if (p === '/users' && m === 'POST') {
    need('*'); if (!DEMO_ROLES[b.role] || !b.name || !/^\S+@\S+\.\S+$/.test(b.email || '') || (b.password || '').length < 6) throw dErr('Datos incompletos (contraseña mín. 6)');
    if (demoDb.users.some(u => u.email === b.email.toLowerCase())) throw dErr('Ese correo ya existe');
    demoDb.users.push({ id: dId('users'), name: b.name, email: b.email.toLowerCase(), password: b.password, role: b.role, phone: '', addresses: [], created_at: dNow() });
    return out({ ok: true });
  }
  if ((mt = p.match(/^\/users\/(\d+)\/role$/)) && m === 'PUT') {
    need('*'); const id = Number(mt[1]); if (!DEMO_ROLES[b.role]) throw dErr('Rol inválido'); if (id === user.id) throw dErr('No puedes cambiar tu propio rol');
    const u = demoDb.users.find(x => x.id === id); if (u) u.role = b.role;
    for (const [t, uid] of Object.entries(demoDb.sessions)) if (uid === id) delete demoDb.sessions[t];
    return out({ ok: true });
  }
  if (p === '/settings' && m === 'PUT') { need('*'); for (const k of Object.keys(demoDb.settings)) if (k in b) demoDb.settings[k] = String(b[k]); return out(demoDb.settings); }
  if (p === '/emails') { need('emails'); return out(demoDb.emails.slice(0, 200)); }
  if (p === '/stats') {
    need('stats');
    const live = demoDb.orders.filter(o => o.status !== 'cancelado'), byDay = {}, byMonth = {}, top = {};
    for (let i = 29; i >= 0; i--) byDay[new Date(Date.now() - i * 864e5).toISOString().slice(0, 10)] = 0;
    for (let i = 11; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); byMonth[d.toISOString().slice(0, 7)] = 0; }
    for (const o of live) {
      const d = o.created_at.slice(0, 10);
      if (d in byDay) byDay[d] += o.total;
      if (d.slice(0, 7) in byMonth) byMonth[d.slice(0, 7)] += o.total;
      for (const i of o.items) { top[i.name] ||= { name: i.name, qty: 0, revenue: 0 }; top[i.name].qty += i.qty; top[i.name].revenue += i.qty * i.price; }
    }
    const lowStock = [];
    for (const pr of demoDb.products) for (const [k, n] of Object.entries(pr.variants)) if (n < 3) lowStock.push({ id: pr.id, name: pr.name, variant: k.replace('|', ' · '), stock: n });
    const sales = live.reduce((a, o) => a + o.total, 0);
    return out({ sales, orders: demoDb.orders.length, pending: demoDb.orders.filter(o => ['pendiente', 'pagado'].includes(o.status)).length,
      customers: demoDb.users.filter(u => u.role === 'cliente').length, avgTicket: live.length ? sales / live.length : 0,
      byDay: Object.entries(byDay), byMonth: Object.entries(byMonth), top: Object.values(top).sort((a, b) => b.qty - a.qty).slice(0, 8), lowStock: lowStock.sort((a, b) => a.stock - b.stock).slice(0, 15) });
  }
  throw dErr('Ruta no encontrada', 404);
}

// Barra de la demo: entrar como admin o cliente con un clic y reiniciar los datos
function demoBar() {
  if (!DEMO || document.getElementById('demoBar')) return;
  const bar = document.createElement('div');
  bar.id = 'demoBar';
  bar.innerHTML = `<b>🧪 DEMO</b><span class="demo-txt">Los cambios se guardan solo en este navegador.</span>
    <button data-demo="admin">Entrar como admin</button><button data-demo="cliente">Entrar como cliente</button><button data-demo="reset">Reiniciar demo</button>`;
  bar.addEventListener('click', e => {
    const a = e.target.closest('[data-demo]')?.dataset.demo; if (!a) return;
    if (a === 'reset') { if (confirm('¿Borrar los cambios de la demo y empezar de nuevo?')) demoReset(); return; }
    demoLoginAs(a).catch(err => toast(err.message));
  });
  document.body.prepend(bar);
}
