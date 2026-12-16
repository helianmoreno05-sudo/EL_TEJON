// EL TEJÓN 2 — servidor (Node.js sin dependencias: http + node:sqlite)
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = process.env.PORT || 3001;
const PUBLIC = path.join(__dirname, 'public');
const UPLOADS = path.join(PUBLIC, 'uploads');
fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });
fs.mkdirSync(UPLOADS, { recursive: true });
const db = new DatabaseSync(path.join(__dirname, 'data', 'tejon.db'));

// Variables de entorno opcionales (ver PUBLICAR.md)
const ENV = {
  SITE_URL: process.env.SITE_URL || '',                 // ej. https://eltejon.com.mx
  MP_ACCESS_TOKEN: process.env.MP_ACCESS_TOKEN || '',   // Mercado Pago (cobro real)
  RESEND_API_KEY: process.env.RESEND_API_KEY || '',     // envío real de correos (resend.com)
  MAIL_FROM: process.env.MAIL_FROM || 'EL TEJÓN <pedidos@eltejon.com.mx>',
};

// ---------- Esquema ----------
db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
  salt TEXT NOT NULL, hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'cliente',
  phone TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS products(
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, description TEXT DEFAULT '',
  category TEXT NOT NULL, gender TEXT NOT NULL DEFAULT 'Unisex', type TEXT DEFAULT 'camiseta',
  price REAL NOT NULL, old_price REAL, sizes TEXT NOT NULL DEFAULT '[]', colors TEXT NOT NULL DEFAULT '[]',
  stock INTEGER NOT NULL DEFAULT 0, image TEXT DEFAULT '', material TEXT DEFAULT '', care TEXT DEFAULT '',
  featured INTEGER DEFAULT 0, active INTEGER DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS orders(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, items TEXT NOT NULL,
  subtotal REAL NOT NULL, shipping REAL NOT NULL, total REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendiente', payment_method TEXT NOT NULL, address TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS reviews(
  id INTEGER PRIMARY KEY AUTOINCREMENT, product_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
  rating INTEGER NOT NULL, comment TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(product_id, user_id));
CREATE TABLE IF NOT EXISTS wishlist(user_id INTEGER NOT NULL, product_id INTEGER NOT NULL, PRIMARY KEY(user_id, product_id));
CREATE TABLE IF NOT EXISTS coupons(
  id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL, type TEXT NOT NULL DEFAULT 'percent',
  value REAL NOT NULL, min_total REAL DEFAULT 0, max_uses INTEGER DEFAULT 0, uses INTEGER DEFAULT 0,
  expires TEXT DEFAULT '', active INTEGER DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS emails(
  id INTEGER PRIMARY KEY AUTOINCREMENT, to_email TEXT, subject TEXT, html TEXT,
  status TEXT DEFAULT 'guardado', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
`);
// Migraciones (columnas nuevas sobre la base de datos de la versión 1)
const addCol = (t, c, def) => { if (!db.prepare(`PRAGMA table_info(${t})`).all().some(x => x.name === c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`); };
addCol('products', 'gallery', "TEXT NOT NULL DEFAULT '[]'");
addCol('products', 'variants', "TEXT NOT NULL DEFAULT '{}'");
addCol('users', 'addresses', "TEXT NOT NULL DEFAULT '[]'");
addCol('users', 'reset_token', 'TEXT');
addCol('users', 'reset_expires', 'INTEGER');
addCol('orders', 'coupon', "TEXT DEFAULT ''");
addCol('orders', 'discount', 'REAL DEFAULT 0');
addCol('orders', 'tracking', "TEXT DEFAULT ''");
addCol('orders', 'payment_ref', "TEXT DEFAULT ''");

const hashPass = (p, salt = crypto.randomBytes(16).toString('hex')) => ({ salt, hash: crypto.scryptSync(p, salt, 64).toString('hex') });
const checkPass = (p, u) => crypto.timingSafeEqual(Buffer.from(hashPass(p, u.salt).hash, 'hex'), Buffer.from(u.hash, 'hex'));
const vkey = (color, size) => `${color}|${size}`;

// ---------- Datos semilla ----------
// Catálogo, ajustes y cupones iniciales: catalogo.json (se usa solo cuando la base de datos está vacía)
const SEED = JSON.parse(fs.readFileSync(path.join(__dirname, 'catalogo.json'), 'utf8'));
if (!db.prepare('SELECT COUNT(*) c FROM users').get().c) {
  // Cuentas iniciales: seed-users.json (no se sube a GitHub). Si no existe, se crea un admin
  // con ADMIN_EMAIL / ADMIN_PASSWORD, o con una contraseña aleatoria que se muestra una sola vez.
  const file = path.join(__dirname, 'seed-users.json');
  let users;
  if (fs.existsSync(file)) users = JSON.parse(fs.readFileSync(file, 'utf8'));
  else {
    const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
    users = [{ name: 'Administrador', email: process.env.ADMIN_EMAIL || 'admin@eltejon.com', password, role: 'admin' }];
    if (!process.env.ADMIN_PASSWORD) console.log(`\n  Admin creado: ${users[0].email}  contraseña: ${password}\n  (guárdala y cámbiala en Mi cuenta → Perfil)\n`);
  }
  const ins = db.prepare('INSERT INTO users(name,email,salt,hash,role) VALUES(?,?,?,?,?)');
  for (const u of users) { const h = hashPass(u.password); ins.run(u.name, u.email, h.salt, h.hash, u.role); }
}
if (!db.prepare('SELECT COUNT(*) c FROM products').get().c) {
  const ins = db.prepare('INSERT INTO products(name,description,category,gender,type,price,old_price,sizes,colors,stock,image,material,care,featured,active,gallery,variants) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)');
  for (const p of SEED.products) ins.run(p.name, p.description, p.category, p.gender, p.type, p.price, p.old_price ?? null, JSON.stringify(p.sizes), JSON.stringify(p.colors),
    Object.values(p.variants).reduce((a, b) => a + b, 0), p.image || '', p.material || '', p.care || '', p.featured ? 1 : 0, JSON.stringify(p.gallery || []), JSON.stringify(p.variants));
}
// Reparte el stock general de productos viejos entre sus combinaciones talla+color
for (const p of db.prepare("SELECT id, sizes, colors, stock FROM products WHERE variants = '{}'").all()) {
  const sizes = JSON.parse(p.sizes), colors = JSON.parse(p.colors), combos = [];
  colors.forEach(c => sizes.forEach(s => combos.push(vkey(c.name, s))));
  const v = {}; combos.forEach((k, i) => v[k] = Math.floor(p.stock / combos.length) + (i < p.stock % combos.length ? 1 : 0));
  db.prepare('UPDATE products SET variants=?, stock=? WHERE id=?').run(JSON.stringify(v), Object.values(v).reduce((a, b) => a + b, 0), p.id);
}
for (const [k, v] of Object.entries(SEED.settings)) db.prepare('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)').run(k, v);
if (!db.prepare('SELECT COUNT(*) c FROM coupons').get().c) {
  const ins = db.prepare('INSERT INTO coupons(code,type,value,min_total,max_uses,expires,active) VALUES(?,?,?,?,?,?,?)');
  for (const c of SEED.coupons) ins.run(c.code, c.type, c.value, c.min_total ?? 0, c.max_uses ?? null, c.expires ?? null, c.active ?? 1);
}
const getSettings = () => Object.fromEntries(db.prepare('SELECT key, value FROM settings').all().map(r => [r.key, r.value]));

// ---------- Roles y permisos ----------
const ROLES = { admin: ['*'], ventas: ['orders', 'stats', 'coupons', 'emails', 'customers'], inventario: ['products', 'reviews', 'stats'], cliente: [] };
const can = (u, perm) => !!u && (ROLES[u.role] || []).some(p => p === '*' || p === perm);
const isStaff = u => !!u && u.role !== 'cliente';

// ---------- Utilidades ----------
const send = (res, code, data, headers = {}) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', ...headers }); res.end(JSON.stringify(data)); };
const readBody = req => new Promise((ok, fail) => {
  let b = ''; req.on('data', c => { b += c; if (b.length > 12e6) { fail(new Error('Archivo demasiado grande')); req.destroy(); } });
  req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch { fail(new Error('JSON inválido')); } });
});
const err = (msg, code = 400) => Object.assign(new Error(msg), { code });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + Number(n).toLocaleString('es-CO', { maximumFractionDigits: 0 }) + ' COP';
const siteUrl = req => ENV.SITE_URL || `http://${req.headers.host}`;

let ratingsCache = null;
const ratings = () => ratingsCache ||= Object.fromEntries(db.prepare('SELECT product_id, AVG(rating) avg, COUNT(*) n FROM reviews GROUP BY product_id').all().map(r => [r.product_id, { avg: Math.round(r.avg * 10) / 10, n: r.n }]));
const parseProduct = p => p && ({ ...p, sizes: JSON.parse(p.sizes), colors: JSON.parse(p.colors), gallery: JSON.parse(p.gallery || '[]'), variants: JSON.parse(p.variants || '{}'), featured: !!p.featured, active: !!p.active, rating: ratings()[p.id] || { avg: 0, n: 0 } });
const parseOrder = o => o && ({ ...o, items: JSON.parse(o.items), address: JSON.parse(o.address) });
const publicUser = u => u && ({ id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone, addresses: JSON.parse(u.addresses || '[]'), perms: ROLES[u.role] || [] });
function auth(req) {
  const t = (req.headers.authorization || '').replace('Bearer ', '');
  return t ? db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?').get(t) || null : null;
}
const newSession = uid => { const t = crypto.randomBytes(32).toString('hex'); db.prepare('INSERT INTO sessions(token,user_id) VALUES(?,?)').run(t, uid); return t; };

function productFields(b) {
  const sizes = Array.isArray(b.sizes) ? b.sizes.map(String) : [];
  const colors = Array.isArray(b.colors) ? b.colors.map(c => ({ name: String(c.name), hex: String(c.hex), ...(c.image ? { image: String(c.image) } : {}) })) : [];
  if (!b.name || !b.category || !(Number(b.price) > 0)) throw err('Nombre, categoría y precio son obligatorios');
  if (!sizes.length || !colors.length) throw err('Agrega al menos una talla y un color');
  const variants = {};
  for (const c of colors) for (const s of sizes) variants[vkey(c.name, s)] = Math.max(0, parseInt(b.variants?.[vkey(c.name, s)]) || 0);
  const stock = Object.values(variants).reduce((a, x) => a + x, 0);
  const gallery = Array.isArray(b.gallery) ? b.gallery.map(String).slice(0, 12) : [];
  return [String(b.name), String(b.description || ''), String(b.category), String(b.gender || 'Unisex'), String(b.type || 'camiseta'),
    Number(b.price), b.old_price ? Number(b.old_price) : null, JSON.stringify(sizes), JSON.stringify(colors), stock, String(b.image || ''),
    String(b.material || ''), String(b.care || ''), b.featured ? 1 : 0, b.active === false ? 0 : 1, JSON.stringify(gallery), JSON.stringify(variants)];
}
const PFIELDS = 'name,description,category,gender,type,price,old_price,sizes,colors,stock,image,material,care,featured,active,gallery,variants';

function checkCoupon(code, subtotal) {
  if (!code) return { code: '', discount: 0 };
  const c = db.prepare('SELECT * FROM coupons WHERE code = ? COLLATE NOCASE').get(String(code).trim());
  if (!c || !c.active) throw err('El cupón no existe o ya no está activo');
  if (c.expires && new Date(c.expires + 'T23:59:59') < new Date()) throw err('El cupón ya expiró');
  if (c.max_uses && c.uses >= c.max_uses) throw err('El cupón ya alcanzó su límite de usos');
  if (subtotal < c.min_total) throw err(`Este cupón aplica en compras desde ${money(c.min_total)}`);
  const discount = Math.min(subtotal, c.type === 'percent' ? Math.round(subtotal * c.value) / 100 : c.value);
  return { code: c.code, discount, label: c.type === 'percent' ? `${c.value}% de descuento` : `${money(c.value)} de descuento` };
}

// ---------- Correos ----------
const STATUS_TEXT = { pendiente: 'recibido y en espera de pago', pagado: 'pagado y en preparación', enviado: 'en camino 🚚', entregado: 'entregado 🎉', cancelado: 'cancelado' };
function emailLayout(title, body) {
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;border:3px solid #121212;border-radius:14px;overflow:hidden">
    <div style="background:#121212;color:#ffd23f;padding:18px 22px;font-size:22px;font-weight:800">EL TEJÓN</div>
    <div style="padding:22px;color:#121212"><h2 style="margin-top:0">${title}</h2>${body}</div>
    <div style="background:#f7f4ee;padding:12px 22px;font-size:12px;color:#6d6a64">Ropa con garra · Este correo se generó automáticamente.</div></div>`;
}
async function sendEmail(to, subject, html) {
  const r = db.prepare('INSERT INTO emails(to_email,subject,html) VALUES(?,?,?)').run(to, subject, html);
  if (!ENV.RESEND_API_KEY) return;
  try {
    const resp = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + ENV.RESEND_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: ENV.MAIL_FROM, to, subject, html }) });
    db.prepare('UPDATE emails SET status=? WHERE id=?').run(resp.ok ? 'enviado' : 'error', r.lastInsertRowid);
  } catch { db.prepare("UPDATE emails SET status='error' WHERE id=?").run(r.lastInsertRowid); }
}
function orderEmail(o, base) {
  const u = db.prepare('SELECT name, email FROM users WHERE id=?').get(o.user_id);
  const rows = o.items.map(i => `<tr><td style="padding:6px 0">${i.qty}× ${esc(i.name)} <small>(${esc(i.size)}, ${esc(i.color)})</small></td><td align="right">${money(i.price * i.qty)}</td></tr>`).join('');
  const body = `<p>Hola ${esc(u.name.split(' ')[0])}, tu pedido <b>#${o.id}</b> está <b>${STATUS_TEXT[o.status]}</b>.</p>
    ${o.tracking ? `<p style="background:#fff8dc;padding:10px;border-radius:8px">Número de guía: <b>${esc(o.tracking)}</b></p>` : ''}
    <table width="100%" style="border-collapse:collapse;font-size:14px">${rows}
    ${o.discount ? `<tr><td>Descuento (${esc(o.coupon)})</td><td align="right">-${money(o.discount)}</td></tr>` : ''}
    <tr><td>Envío</td><td align="right">${o.shipping ? money(o.shipping) : 'GRATIS'}</td></tr>
    <tr><td><b>Total</b></td><td align="right"><b>${money(o.total)}</b></td></tr></table>
    <p><a href="${base}/#/cuenta" style="display:inline-block;background:#ff5a1f;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:800">Ver mi pedido</a></p>`;
  sendEmail(u.email, `Pedido #${o.id}: ${STATUS_TEXT[o.status]}`, emailLayout(`Pedido #${o.id}`, body));
}

// ---------- Mercado Pago (se activa con MP_ACCESS_TOKEN) ----------
async function mercadoPagoPreference(o, base, email) {
  const resp = await fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'POST', headers: { Authorization: 'Bearer ' + ENV.MP_ACCESS_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ title: `EL TEJÓN pedido #${o.id}`, quantity: 1, currency_id: 'COP', unit_price: Number(o.total) }],
      payer: { email }, external_reference: String(o.id),
      back_urls: { success: `${base}/#/exito/${o.id}`, pending: `${base}/#/exito/${o.id}`, failure: `${base}/#/cuenta` },
      auto_return: 'approved', notification_url: `${base}/api/payments/mp/webhook`,
    }),
  });
  const data = await resp.json();
  if (!resp.ok) throw err('No se pudo iniciar el pago con Mercado Pago');
  return data.init_point;
}

// ---------- API ----------
async function api(req, res, url) {
  const m = req.method, p = url.pathname, user = auth(req), base = siteUrl(req);
  const needUser = () => { if (!user) throw err('Inicia sesión para continuar', 401); };
  const need = perm => { needUser(); if (!can(user, perm)) throw err('No tienes permiso para esta sección', 403); };
  let mt;

  // --- Autenticación y perfil ---
  if (p === '/api/auth/register' && m === 'POST') {
    const b = await readBody(req);
    if (!b.name || !/^\S+@\S+\.\S+$/.test(b.email || '') || (b.password || '').length < 6) throw err('Nombre, correo válido y contraseña (mín. 6) son obligatorios');
    if (db.prepare('SELECT id FROM users WHERE email=?').get(b.email.toLowerCase())) throw err('Ese correo ya está registrado', 409);
    const h = hashPass(b.password);
    const r = db.prepare('INSERT INTO users(name,email,salt,hash,role,phone) VALUES(?,?,?,?,?,?)').run(b.name, b.email.toLowerCase(), h.salt, h.hash, 'cliente', b.phone || '');
    const u = db.prepare('SELECT * FROM users WHERE id=?').get(r.lastInsertRowid);
    sendEmail(u.email, '¡Bienvenido a la manada! 🦡', emailLayout(`¡Hola, ${esc(u.name.split(' ')[0])}!`, `<p>Gracias por crear tu cuenta en EL TEJÓN. Usa el cupón <b>TEJON10</b> en tu primera compra.</p>`));
    return send(res, 201, { token: newSession(u.id), user: publicUser(u) });
  }
  if (p === '/api/auth/login' && m === 'POST') {
    const b = await readBody(req);
    const u = db.prepare('SELECT * FROM users WHERE email=?').get(String(b.email || '').toLowerCase());
    if (!u || !checkPass(String(b.password || ''), u)) throw err('Correo o contraseña incorrectos', 401);
    return send(res, 200, { token: newSession(u.id), user: publicUser(u) });
  }
  if (p === '/api/auth/me' && m === 'GET') { needUser(); return send(res, 200, { user: publicUser(user) }); }
  if (p === '/api/auth/logout' && m === 'POST') { db.prepare('DELETE FROM sessions WHERE token=?').run((req.headers.authorization || '').replace('Bearer ', '')); return send(res, 200, { ok: true }); }
  if (p === '/api/auth/forgot' && m === 'POST') {
    const b = await readBody(req);
    const u = db.prepare('SELECT * FROM users WHERE email=?').get(String(b.email || '').toLowerCase());
    if (u) {
      const t = crypto.randomBytes(24).toString('hex');
      db.prepare('UPDATE users SET reset_token=?, reset_expires=? WHERE id=?').run(t, Date.now() + 3600e3, u.id);
      sendEmail(u.email, 'Recupera tu contraseña', emailLayout('Recupera tu contraseña', `<p>Haz clic para elegir una nueva contraseña (válido 1 hora):</p><p><a href="${base}/#/reset/${t}" style="display:inline-block;background:#ff5a1f;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:800">Cambiar contraseña</a></p><p style="font-size:12px">Si no lo pediste, ignora este correo.</p>`));
    }
    return send(res, 200, { ok: true }); // misma respuesta exista o no el correo
  }
  if (p === '/api/auth/reset' && m === 'POST') {
    const b = await readBody(req);
    const u = b.token && db.prepare('SELECT * FROM users WHERE reset_token=?').get(String(b.token));
    if (!u || u.reset_expires < Date.now()) throw err('El enlace no es válido o ya expiró');
    if ((b.password || '').length < 6) throw err('La contraseña debe tener al menos 6 caracteres');
    const h = hashPass(b.password);
    db.prepare('UPDATE users SET salt=?, hash=?, reset_token=NULL, reset_expires=NULL WHERE id=?').run(h.salt, h.hash, u.id);
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id);
    return send(res, 200, { token: newSession(u.id), user: publicUser(u) });
  }
  if (p === '/api/me' && m === 'PUT') {
    needUser();
    const b = await readBody(req);
    if (b.new_password) {
      if (!checkPass(String(b.current_password || ''), user)) throw err('La contraseña actual no es correcta');
      if (b.new_password.length < 6) throw err('La nueva contraseña debe tener al menos 6 caracteres');
      const h = hashPass(b.new_password); db.prepare('UPDATE users SET salt=?, hash=? WHERE id=?').run(h.salt, h.hash, user.id);
    }
    const addresses = Array.isArray(b.addresses) ? b.addresses.slice(0, 10) : JSON.parse(user.addresses || '[]');
    db.prepare('UPDATE users SET name=?, phone=?, addresses=? WHERE id=?').run(String(b.name || user.name), String(b.phone ?? user.phone), JSON.stringify(addresses), user.id);
    return send(res, 200, { user: publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(user.id)) });
  }

  // --- Ajustes públicos y catálogo ---
  if (p === '/api/meta' && m === 'GET') {
    const rows = db.prepare('SELECT category, gender, sizes, colors, price FROM products WHERE active=1').all();
    const cats = new Set(), gens = new Set(), sizes = new Set(), colors = new Map();
    for (const r of rows) { cats.add(r.category); gens.add(r.gender); JSON.parse(r.sizes).forEach(s => sizes.add(s)); JSON.parse(r.colors).forEach(c => colors.set(c.name, { name: c.name, hex: c.hex })); }
    const s = getSettings();
    return send(res, 200, { categories: [...cats], genders: [...gens], sizes: [...sizes], colors: [...colors.values()], settings: s,
      shippingCost: Number(s.shipping_cost), shippingFreeFrom: Number(s.free_from), statuses: Object.keys(STATUS_TEXT),
      payments: { mercadopago: !!ENV.MP_ACCESS_TOKEN }, emailLive: !!ENV.RESEND_API_KEY });
  }
  if (p === '/api/products' && m === 'GET') {
    const q = url.searchParams, all = q.get('all') === '1' && can(user, 'products');
    let list = db.prepare(`SELECT * FROM products ${all ? '' : 'WHERE active=1'} ORDER BY id DESC`).all().map(parseProduct);
    const s = (q.get('q') || '').toLowerCase().trim();
    if (s) list = list.filter(x => (x.name + ' ' + x.description + ' ' + x.category).toLowerCase().includes(s));
    const multi = k => (q.get(k) || '').split(',').filter(Boolean);
    const cats = multi('category'), gens = multi('gender'), sizes = multi('size'), cols = multi('color'), ids = multi('ids').map(Number);
    if (q.has('ids')) list = list.filter(x => ids.includes(x.id));
    if (cats.length) list = list.filter(x => cats.includes(x.category));
    // Lo unisex aparece también al filtrar Hombre o Mujer
    if (gens.length) list = list.filter(x => gens.includes(x.gender) || (x.gender === 'Unisex' && gens.some(g => g === 'Hombre' || g === 'Mujer')));
    // Talla y color se revisan juntos: debe haber piezas de esa combinación
    if (sizes.length || cols.length) list = list.filter(x => Object.entries(x.variants).some(([k, n]) => {
      const [c, s] = k.split('|');
      return n > 0 && (!sizes.length || sizes.includes(s)) && (!cols.length || cols.includes(c));
    }));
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
    return send(res, 200, list);
  }
  if ((mt = p.match(/^\/api\/products\/(\d+)$/))) {
    const id = Number(mt[1]);
    if (m === 'GET') {
      const pr = parseProduct(db.prepare('SELECT * FROM products WHERE id=?').get(id));
      if (!pr || (!pr.active && !can(user, 'products'))) throw err('Producto no encontrado', 404);
      return send(res, 200, pr);
    }
    need('products');
    if (m === 'PUT') { db.prepare(`UPDATE products SET ${PFIELDS.split(',').map(f => f + '=?').join(',')} WHERE id=?`).run(...productFields(await readBody(req)), id); return send(res, 200, parseProduct(db.prepare('SELECT * FROM products WHERE id=?').get(id))); }
    if (m === 'DELETE') { db.prepare('DELETE FROM products WHERE id=?').run(id); db.prepare('DELETE FROM reviews WHERE product_id=?').run(id); ratingsCache = null; return send(res, 200, { ok: true }); }
  }
  if (p === '/api/products' && m === 'POST') {
    need('products');
    const r = db.prepare(`INSERT INTO products(${PFIELDS}) VALUES(${PFIELDS.split(',').map(() => '?').join(',')})`).run(...productFields(await readBody(req)));
    return send(res, 201, parseProduct(db.prepare('SELECT * FROM products WHERE id=?').get(r.lastInsertRowid)));
  }
  if (p === '/api/upload' && m === 'POST') {
    needUser(); if (!isStaff(user)) throw err('Sin permiso', 403);
    const b = await readBody(req);
    const mm = String(b.data || '').match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
    if (!mm) throw err('Imagen no válida');
    const name = crypto.randomBytes(8).toString('hex') + '.' + (mm[1] === 'jpeg' ? 'jpg' : mm[1]);
    fs.writeFileSync(path.join(UPLOADS, name), Buffer.from(mm[2], 'base64'));
    return send(res, 201, { url: '/uploads/' + name });
  }

  // --- Reseñas ---
  if ((mt = p.match(/^\/api\/products\/(\d+)\/reviews$/))) {
    const id = Number(mt[1]);
    const bought = user && db.prepare("SELECT items FROM orders WHERE user_id=? AND status!='cancelado'").all(user.id).some(o => JSON.parse(o.items).some(i => i.id === id));
    if (m === 'GET') {
      const list = db.prepare('SELECT r.id, r.rating, r.comment, r.created_at, r.user_id, u.name FROM reviews r JOIN users u ON u.id=r.user_id WHERE product_id=? ORDER BY r.id DESC').all(id)
        .map(r => ({ id: r.id, rating: r.rating, comment: r.comment, created_at: r.created_at, name: r.name.split(' ')[0] + (r.name.split(' ')[1] ? ' ' + r.name.split(' ')[1][0] + '.' : ''), mine: user?.id === r.user_id }));
      return send(res, 200, { reviews: list, canReview: !!bought, loggedIn: !!user });
    }
    if (m === 'POST') {
      needUser(); if (!bought) throw err('Solo puedes opinar sobre productos que compraste');
      const b = await readBody(req); const rating = Math.min(5, Math.max(1, parseInt(b.rating) || 0));
      db.prepare('INSERT INTO reviews(product_id,user_id,rating,comment) VALUES(?,?,?,?) ON CONFLICT(product_id,user_id) DO UPDATE SET rating=excluded.rating, comment=excluded.comment, created_at=CURRENT_TIMESTAMP').run(id, user.id, rating, String(b.comment || '').slice(0, 800));
      ratingsCache = null; return send(res, 201, { ok: true });
    }
  }
  if (p === '/api/reviews' && m === 'GET') { need('reviews'); return send(res, 200, db.prepare('SELECT r.*, u.name user_name, p.name product_name FROM reviews r JOIN users u ON u.id=r.user_id JOIN products p ON p.id=r.product_id ORDER BY r.id DESC').all()); }
  if ((mt = p.match(/^\/api\/reviews\/(\d+)$/)) && m === 'DELETE') {
    needUser(); const r = db.prepare('SELECT * FROM reviews WHERE id=?').get(Number(mt[1]));
    if (!r || (r.user_id !== user.id && !can(user, 'reviews'))) throw err('Sin permiso', 403);
    db.prepare('DELETE FROM reviews WHERE id=?').run(r.id); ratingsCache = null; return send(res, 200, { ok: true });
  }

  // --- Favoritos ---
  if (p === '/api/wishlist' && m === 'GET') { needUser(); return send(res, 200, db.prepare('SELECT product_id FROM wishlist WHERE user_id=?').all(user.id).map(r => r.product_id)); }
  if ((mt = p.match(/^\/api\/wishlist\/(\d+)$/))) {
    needUser(); const id = Number(mt[1]);
    if (m === 'POST') db.prepare('INSERT OR IGNORE INTO wishlist(user_id,product_id) VALUES(?,?)').run(user.id, id);
    if (m === 'DELETE') db.prepare('DELETE FROM wishlist WHERE user_id=? AND product_id=?').run(user.id, id);
    return send(res, 200, { ok: true });
  }

  // --- Cupones ---
  if (p === '/api/coupons/check' && m === 'GET') return send(res, 200, checkCoupon(url.searchParams.get('code'), Number(url.searchParams.get('subtotal')) || 0));
  if (p === '/api/coupons' && m === 'GET') { need('coupons'); return send(res, 200, db.prepare('SELECT * FROM coupons ORDER BY id DESC').all()); }
  if (p === '/api/coupons' && m === 'POST') {
    need('coupons'); const b = await readBody(req);
    const code = String(b.code || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!code || !(Number(b.value) > 0)) throw err('Código y valor son obligatorios');
    if (b.type === 'percent' && Number(b.value) > 100) throw err('El porcentaje no puede pasar de 100');
    try { db.prepare('INSERT INTO coupons(code,type,value,min_total,max_uses,expires) VALUES(?,?,?,?,?,?)').run(code, b.type === 'fixed' ? 'fixed' : 'percent', Number(b.value), Number(b.min_total) || 0, parseInt(b.max_uses) || 0, String(b.expires || '')); }
    catch { throw err('Ya existe un cupón con ese código'); }
    return send(res, 201, { ok: true });
  }
  if ((mt = p.match(/^\/api\/coupons\/(\d+)$/))) {
    need('coupons');
    if (m === 'PUT') { const b = await readBody(req); db.prepare('UPDATE coupons SET active=? WHERE id=?').run(b.active ? 1 : 0, Number(mt[1])); }
    if (m === 'DELETE') db.prepare('DELETE FROM coupons WHERE id=?').run(Number(mt[1]));
    return send(res, 200, { ok: true });
  }

  // --- Pedidos ---
  if (p === '/api/orders' && m === 'POST') {
    needUser();
    const b = await readBody(req), s = getSettings();
    if (!Array.isArray(b.items) || !b.items.length) throw err('El carrito está vacío');
    const a = b.address || {};
    if (!a.name || !a.street || !a.city || !a.zip || !a.phone) throw err('Completa la dirección de envío');
    const methods = ['tarjeta', 'paypal', 'transferencia', 'oxxo', 'contraentrega', ...(ENV.MP_ACCESS_TOKEN ? ['mercadopago'] : [])];
    if (!methods.includes(b.payment_method)) throw err('Método de pago inválido');
    const items = [], want = new Map(); let subtotal = 0;
    for (const it of b.items) {
      const pr = parseProduct(db.prepare('SELECT * FROM products WHERE id=? AND active=1').get(Number(it.id)));
      const qty = Math.max(1, parseInt(it.qty) || 1);
      if (!pr) throw err('Un producto ya no está disponible');
      const color = pr.colors.find(c => c.name === it.color);
      if (!pr.sizes.includes(it.size) || !color) throw err(`Talla o color no válido para ${pr.name}`);
      const k = `${pr.id}::${vkey(it.color, it.size)}`;
      want.set(k, (want.get(k) || 0) + qty);
      const avail = pr.variants[vkey(it.color, it.size)] || 0;
      if (want.get(k) > avail) throw err(avail ? `Solo quedan ${avail} de ${pr.name} en ${it.color} talla ${it.size}` : `${pr.name} en ${it.color} talla ${it.size} está agotado`);
      items.push({ id: pr.id, name: pr.name, type: pr.type, image: color.image || pr.image, price: pr.price, size: it.size, color: it.color, hex: color.hex, qty });
      subtotal += pr.price * qty;
    }
    const cp = checkCoupon(b.coupon, subtotal);
    const after = subtotal - cp.discount;
    const shipping = after >= Number(s.free_from) ? 0 : Number(s.shipping_cost);
    const status = ['tarjeta', 'paypal'].includes(b.payment_method) ? 'pagado' : 'pendiente'; // pagos simulados
    let order;
    db.exec('BEGIN');
    try {
      for (const [k, q] of want) {
        const [pid, vk] = k.split('::');
        const v = JSON.parse(db.prepare('SELECT variants FROM products WHERE id=?').get(Number(pid)).variants);
        v[vk] -= q;
        db.prepare('UPDATE products SET variants=?, stock=stock-? WHERE id=?').run(JSON.stringify(v), q, Number(pid));
      }
      if (cp.code) db.prepare('UPDATE coupons SET uses=uses+1 WHERE code=?').run(cp.code);
      const r = db.prepare('INSERT INTO orders(user_id,items,subtotal,shipping,total,status,payment_method,address,coupon,discount) VALUES(?,?,?,?,?,?,?,?,?,?)')
        .run(user.id, JSON.stringify(items), subtotal, shipping, after + shipping, status, b.payment_method, JSON.stringify(a), cp.code, cp.discount);
      db.exec('COMMIT');
      order = parseOrder(db.prepare('SELECT * FROM orders WHERE id=?').get(r.lastInsertRowid));
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    orderEmail(order, base);
    if (b.payment_method === 'mercadopago') order.redirect = await mercadoPagoPreference(order, base, user.email);
    return send(res, 201, order);
  }
  if (p === '/api/orders' && m === 'GET') {
    need('orders');
    return send(res, 200, db.prepare('SELECT o.*, u.name user_name, u.email user_email FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.id DESC').all().map(parseOrder));
  }
  if (p === '/api/orders/mine' && m === 'GET') { needUser(); return send(res, 200, db.prepare('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC').all(user.id).map(parseOrder)); }
  if ((mt = p.match(/^\/api\/orders\/(\d+)\/status$/)) && m === 'PUT') {
    need('orders');
    const b = await readBody(req);
    if (!STATUS_TEXT[b.status]) throw err('Estado inválido');
    const o = parseOrder(db.prepare('SELECT * FROM orders WHERE id=?').get(Number(mt[1])));
    if (!o) throw err('Pedido no encontrado', 404);
    if (o.status === 'cancelado' && b.status !== 'cancelado') throw err('Un pedido cancelado no se puede reactivar');
    if (b.status === 'cancelado' && o.status !== 'cancelado') restock(o);
    db.prepare('UPDATE orders SET status=?, tracking=? WHERE id=?').run(b.status, String(b.tracking ?? o.tracking ?? ''), o.id);
    if (b.status !== o.status) orderEmail(parseOrder(db.prepare('SELECT * FROM orders WHERE id=?').get(o.id)), base);
    return send(res, 200, { ok: true });
  }
  if ((mt = p.match(/^\/api\/orders\/(\d+)\/cancel$/)) && m === 'POST') {
    needUser();
    const o = parseOrder(db.prepare('SELECT * FROM orders WHERE id=?').get(Number(mt[1])));
    if (!o || (o.user_id !== user.id && !can(user, 'orders'))) throw err('Pedido no encontrado', 404);
    if (!['pendiente', 'pagado'].includes(o.status)) throw err('Este pedido ya no se puede cancelar');
    restock(o);
    db.prepare("UPDATE orders SET status='cancelado' WHERE id=?").run(o.id);
    orderEmail({ ...o, status: 'cancelado' }, base);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/payments/mp/webhook' && m === 'POST') {
    const b = await readBody(req).catch(() => ({}));
    const pid = b?.data?.id || url.searchParams.get('data.id');
    if (ENV.MP_ACCESS_TOKEN && pid) {
      // Se consulta el pago directamente a Mercado Pago: no se confía en el contenido del aviso
      const r = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(pid)}`, { headers: { Authorization: 'Bearer ' + ENV.MP_ACCESS_TOKEN } });
      const pay = await r.json();
      if (pay.status === 'approved' && pay.external_reference) {
        db.prepare("UPDATE orders SET status='pagado', payment_ref=? WHERE id=? AND status='pendiente'").run(String(pay.id), Number(pay.external_reference));
      }
    }
    return send(res, 200, { ok: true });
  }

  // --- Administración ---
  if (p === '/api/users' && m === 'GET') {
    need('customers');
    return send(res, 200, db.prepare(`SELECT u.id,u.name,u.email,u.role,u.phone,u.created_at,
      (SELECT COUNT(*) FROM orders o WHERE o.user_id=u.id) orders,
      (SELECT COALESCE(SUM(total),0) FROM orders o WHERE o.user_id=u.id AND o.status!='cancelado') spent FROM users u ORDER BY u.id DESC`).all());
  }
  if (p === '/api/users' && m === 'POST') {
    need('*'); const b = await readBody(req);
    if (!ROLES[b.role] || !b.name || !/^\S+@\S+\.\S+$/.test(b.email || '') || (b.password || '').length < 6) throw err('Datos incompletos (contraseña mín. 6)');
    if (db.prepare('SELECT id FROM users WHERE email=?').get(b.email.toLowerCase())) throw err('Ese correo ya existe');
    const h = hashPass(b.password);
    db.prepare('INSERT INTO users(name,email,salt,hash,role) VALUES(?,?,?,?,?)').run(b.name, b.email.toLowerCase(), h.salt, h.hash, b.role);
    return send(res, 201, { ok: true });
  }
  if ((mt = p.match(/^\/api\/users\/(\d+)\/role$/)) && m === 'PUT') {
    need('*'); const b = await readBody(req), id = Number(mt[1]);
    if (!ROLES[b.role]) throw err('Rol inválido');
    if (id === user.id) throw err('No puedes cambiar tu propio rol');
    db.prepare('UPDATE users SET role=? WHERE id=?').run(b.role, id);
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/settings' && m === 'PUT') {
    need('*'); const b = await readBody(req);
    for (const k of Object.keys(SEED.settings)) if (k in b) db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, String(b[k]));
    return send(res, 200, getSettings());
  }
  if (p === '/api/emails' && m === 'GET') { need('emails'); return send(res, 200, db.prepare('SELECT * FROM emails ORDER BY id DESC LIMIT 200').all()); }
  if (p === '/api/stats' && m === 'GET') {
    need('stats');
    const g = sql => db.prepare(sql).get().v;
    const orders = db.prepare("SELECT total, items, created_at FROM orders WHERE status!='cancelado'").all();
    const byDay = {}, byMonth = {}, top = {};
    for (let i = 29; i >= 0; i--) byDay[new Date(Date.now() - i * 864e5).toISOString().slice(0, 10)] = 0;
    for (let i = 11; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); byMonth[d.toISOString().slice(0, 7)] = 0; }
    for (const o of orders) {
      const d = o.created_at.slice(0, 10);
      if (d in byDay) byDay[d] += o.total;
      if (d.slice(0, 7) in byMonth) byMonth[d.slice(0, 7)] += o.total;
      for (const i of JSON.parse(o.items)) { top[i.name] ||= { name: i.name, qty: 0, revenue: 0 }; top[i.name].qty += i.qty; top[i.name].revenue += i.qty * i.price; }
    }
    const lowStock = [];
    for (const pr of db.prepare('SELECT id, name, variants FROM products').all())
      for (const [k, n] of Object.entries(JSON.parse(pr.variants))) if (n < 3) lowStock.push({ id: pr.id, name: pr.name, variant: k.replace('|', ' · '), stock: n });
    return send(res, 200, {
      sales: g("SELECT COALESCE(SUM(total),0) v FROM orders WHERE status!='cancelado'"), orders: g('SELECT COUNT(*) v FROM orders'),
      pending: g("SELECT COUNT(*) v FROM orders WHERE status IN ('pendiente','pagado')"), customers: g("SELECT COUNT(*) v FROM users WHERE role='cliente'"),
      avgTicket: g("SELECT COALESCE(AVG(total),0) v FROM orders WHERE status!='cancelado'"),
      byDay: Object.entries(byDay), byMonth: Object.entries(byMonth),
      top: Object.values(top).sort((a, b) => b.qty - a.qty).slice(0, 8), lowStock: lowStock.sort((a, b) => a.stock - b.stock).slice(0, 15),
    });
  }
  throw err('Ruta no encontrada', 404);
}
function restock(o) {
  db.exec('BEGIN');
  for (const it of o.items) {
    const pr = db.prepare('SELECT variants FROM products WHERE id=?').get(it.id); if (!pr) continue;
    const v = JSON.parse(pr.variants), k = vkey(it.color, it.size); v[k] = (v[k] || 0) + it.qty;
    db.prepare('UPDATE products SET variants=?, stock=stock+? WHERE id=?').run(JSON.stringify(v), it.qty, it.id);
  }
  db.exec('COMMIT');
}

// ---------- SEO: páginas para compartir, sitemap y robots ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain' };
function seoRoutes(req, res, url) {
  const base = siteUrl(req);
  let mt;
  if ((mt = url.pathname.match(/^\/p\/(\d+)$/))) {
    const pr = parseProduct(db.prepare('SELECT * FROM products WHERE id=? AND active=1').get(Number(mt[1])));
    if (!pr) return false;
    const img = pr.colors[0]?.image || pr.image || '/img/logo.jpg', abs = img.startsWith('http') ? img : base + img;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${esc(pr.name)} · EL TEJÓN</title>
      <meta name="description" content="${esc(pr.description)}">
      <meta property="og:type" content="product"><meta property="og:title" content="${esc(pr.name)} · ${money(pr.price)}">
      <meta property="og:description" content="${esc(pr.description)}"><meta property="og:image" content="${esc(abs)}">
      <meta property="og:url" content="${base}/p/${pr.id}"><meta name="twitter:card" content="summary_large_image">
      <meta http-equiv="refresh" content="0;url=/#/producto/${pr.id}"></head><body><a href="/#/producto/${pr.id}">${esc(pr.name)}</a></body></html>`);
    return true;
  }
  if (url.pathname === '/sitemap.xml') {
    const ids = db.prepare('SELECT id FROM products WHERE active=1').all();
    res.writeHead(200, { 'Content-Type': MIME['.xml'] });
    res.end(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${base}/</loc></url>${ids.map(r => `<url><loc>${base}/p/${r.id}</loc></url>`).join('')}</urlset>`);
    return true;
  }
  if (url.pathname === '/robots.txt') { res.writeHead(200, { 'Content-Type': MIME['.txt'] }); res.end(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${base}/sitemap.xml\n`); return true; }
  return false;
}
function serveStatic(res, pathname) {
  let rel; try { rel = decodeURIComponent(pathname); } catch { rel = '/'; }
  let file = path.normalize(path.join(PUBLIC, rel === '/' ? 'index.html' : rel));
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUBLIC, 'index.html');
  const ext = path.extname(file);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    try { await api(req, res, url); } catch (e) { send(res, e.code || 400, { error: e.message || 'Error' }); }
  } else if (!seoRoutes(req, res, url)) serveStatic(res, url.pathname);
}).listen(PORT, () => console.log(`EL TEJÓN 2 corriendo en http://localhost:${PORT}`));
