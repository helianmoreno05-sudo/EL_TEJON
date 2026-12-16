/* EL TEJÓN 2 — panel de administración */
const ROLE_NAMES = { admin: 'Administrador (todo)', ventas: 'Ventas (pedidos, cupones, clientes)', inventario: 'Inventario (productos, reseñas)', cliente: 'Cliente' };
const ADMIN_NAV = [
  ['dashboard', '📊 Resumen', 'stats'], ['productos', '👕 Productos', 'products'], ['pedidos', '📦 Pedidos', 'orders'],
  ['cupones', '🎟️ Cupones', 'coupons'], ['resenas', '⭐ Reseñas', 'reviews'], ['clientes', '👥 Clientes y equipo', 'customers'],
  ['correos', '✉️ Correos', 'emails'], ['ajustes', '⚙️ Portada y ajustes', '*'],
];

function barChart(rows, fmt = v => money(v).replace(' COP', ''), labelFmt = l => l) {
  const max = Math.max(1, ...rows.map(r => r[1]));
  return `<div class="bars">${rows.map(([l, v]) => `<div class="bar" title="${esc(labelFmt(l))}: ${esc(fmt(v))}"><i style="height:${Math.max(2, v / max * 100)}%"></i><span>${esc(labelFmt(l))}</span></div>`).join('')}</div>`;
}
function downloadCSV(name, rows) {
  const csv = '﻿' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function viewAdmin(sub, arg) {
  if (!state.user || state.user.role === 'cliente') { toast('Acceso solo para el equipo de EL TEJÓN'); location.hash = '#/login'; return; }
  const nav = ADMIN_NAV.filter(n => can(n[2]));
  if (!sub) sub = nav[0][0];
  const active = sub === 'producto' ? 'productos' : sub;
  if (!nav.some(n => n[0] === active)) { toast('No tienes permiso para esa sección'); location.hash = '#/admin/' + nav[0][0]; return; }
  await loadMeta();
  app.innerHTML = `<div class="admin"><nav class="admin-nav"><h3>Panel Tejón</h3><p class="note role-note">${esc(ROLE_NAMES[state.user.role])}</p>
    ${nav.map(([k, n]) => `<a href="#/admin/${k}" class="${active === k ? 'on' : ''}">${n}</a>`).join('')}<a href="#/">🏠 Ver tienda</a><a href="#" id="alo">🚪 Salir</a></nav><div class="admin-main" id="am"><p class="note">Cargando…</p></div></div>`;
  $('#alo').onclick = e => { e.preventDefault(); logout(); };
  const am = $('#am');
  const V = { dashboard: adminDashboard, productos: adminProducts, producto: adminProductForm, pedidos: adminOrders, cupones: adminCoupons, resenas: adminReviews, clientes: adminUsers, correos: adminEmails, ajustes: adminSettings };
  await V[sub](am, arg);
}

async function adminDashboard(am) {
  const s = await api('/stats');
  const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const maxTop = Math.max(1, ...s.top.map(t => t.qty));
  am.innerHTML = `<h1>Resumen</h1><div class="stats">
    <div class="stat hl"><span>Ventas totales</span><b>${money(s.sales).replace(' COP', '')}</b></div><div class="stat"><span>Pedidos</span><b>${s.orders}</b></div>
    <div class="stat"><span>Por atender</span><b>${s.pending}</b></div><div class="stat"><span>Ticket promedio</span><b>${money(Math.round(s.avgTicket)).replace(' COP', '')}</b></div></div>
    <div class="box"><h3>Ventas de los últimos 30 días</h3>${barChart(s.byDay, undefined, l => l.slice(8) + '/' + l.slice(5, 7))}</div>
    <div class="grid2" style="align-items:start">
      <div class="box"><h3>Ventas por mes</h3>${barChart(s.byMonth, undefined, l => months[Number(l.slice(5)) - 1])}</div>
      <div class="box"><h3>Más vendidos</h3>${s.top.length ? s.top.map(t => `<div class="hbar"><span>${esc(t.name)}</span><div><i style="width:${t.qty / maxTop * 100}%"></i></div><b>${t.qty} pzas</b></div>`).join('') : '<p class="note">Aún no hay ventas.</p>'}</div></div>
    <div class="box"><h3>⚠️ Inventario bajo (menos de 3 piezas por talla/color)</h3><div class="table-wrap"><table><tr><th>Producto</th><th>Color · Talla</th><th>Piezas</th><th></th></tr>
      ${s.lowStock.map(p => `<tr><td>${esc(p.name)}</td><td>${esc(p.variant)}</td><td><b style="color:${p.stock ? 'var(--orange)' : 'var(--red)'}">${p.stock}</b></td><td>${can('products') ? `<a class="btn btn-sm btn-ghost" href="#/admin/producto/${p.id}">Reabastecer</a>` : ''}</td></tr>`).join('') || '<tr><td colspan="4">Todo en orden ✔</td></tr>'}</table></div></div>`;
}

async function adminProducts(am) {
  const list = await api('/products?all=1');
  am.innerHTML = `<div class="admin-head"><h1>Productos (${list.length})</h1><a class="btn btn-orange" href="#/admin/producto/nuevo">+ Nuevo producto</a></div>
    <input class="input" id="psearch" placeholder="Buscar producto..." style="margin-bottom:14px;max-width:340px">
    <div class="table-wrap"><table><thead><tr><th></th><th>Producto</th><th>Categoría</th><th>Precio</th><th>Piezas</th><th>Colores</th><th>⭐</th><th>Estado</th><th></th></tr></thead><tbody>
    ${list.map(p => `<tr data-n="${esc(p.name.toLowerCase())}"><td><div class="tthumb" style="${tint(p.colors[0]?.hex || '#111')}">${productVisual(p, null, p.colors[0]?.image)}</div></td><td><b>${esc(p.name)}</b><div class="note">${esc(p.gender)} · ${p.sizes.map(esc).join(', ')}</div></td><td>${esc(p.category)}</td>
      <td><b>${money(p.price)}</b>${p.old_price ? `<div class="note"><s>${money(p.old_price)}</s></div>` : ''}</td><td><b style="color:${p.stock === 0 ? 'var(--red)' : p.stock < 10 ? 'var(--orange)' : 'inherit'}">${p.stock}</b></td>
      <td><div class="swatches">${p.colors.map(c => `<span class="sw" style="background:${c.hex}" title="${esc(c.name)}"></span>`).join('')}</div></td><td>${p.rating.n ? `${p.rating.avg} (${p.rating.n})` : '—'}</td>
      <td><span class="pill ${p.active ? 'on' : 'off'}">${p.active ? 'Visible' : 'Oculto'}</span>${p.featured ? ' <span class="pill">★ Top</span>' : ''}</td>
      <td><div class="row-actions"><a class="btn btn-sm btn-ghost" href="#/admin/producto/${p.id}">Editar</a><button class="btn btn-sm btn-danger" data-del="${p.id}" aria-label="Eliminar">✕</button></div></td></tr>`).join('')}</tbody></table></div>`;
  $('#psearch').oninput = e => $$('tbody tr', am).forEach(r => r.hidden = !r.dataset.n.includes(e.target.value.toLowerCase()));
  $$('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('¿Eliminar este producto definitivamente? También se borran sus reseñas.')) return; await api('/products/' + b.dataset.del, { method: 'DELETE' }); toast('Producto eliminado'); state.meta = null; viewAdmin('productos'); });
}

async function adminProductForm(am, id) {
  const isNew = id === 'nuevo', M = state.meta;
  const p = isNew ? { name: '', description: '', category: '', gender: 'Unisex', type: 'camiseta', price: '', old_price: '', sizes: ['S', 'M', 'L'], colors: [{ name: 'Negro', hex: '#151515' }], variants: {}, gallery: [], image: '', material: '', care: '', featured: false, active: true } : await api('/products/' + id);
  const PRESET = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '28', '30', '32', '34', '36', '38', 'Única'];
  let sizes = [...p.sizes], colors = p.colors.map(c => ({ ...c })), gallery = [...p.gallery], variants = { ...p.variants };
  am.innerHTML = `<a href="#/admin/productos" class="link">← Volver a productos</a><h1 style="margin-top:8px">${isNew ? 'Nuevo producto' : 'Editar producto'}</h1>
  <form id="pf" class="prod-form"><div>
    <div class="box"><h3>Información</h3>
      <div class="field"><label>Nombre *</label><input class="input" name="name" value="${esc(p.name)}" required></div>
      <div class="field"><label>Descripción</label><textarea class="input" name="description" rows="3">${esc(p.description)}</textarea></div>
      <div class="grid3"><div class="field"><label>Categoría *</label><input class="input" name="category" list="catlist" value="${esc(p.category)}" required><datalist id="catlist">${M.categories.map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
        <div class="field"><label>Para</label><select class="input" name="gender">${['Unisex', 'Hombre', 'Mujer', 'Niños'].map(g => `<option ${g === p.gender ? 'selected' : ''}>${g}</option>`).join('')}</select></div>
        <div class="field"><label>Tipo de prenda</label><select class="input" name="type">${Object.entries(TYPES).map(([k, n]) => `<option value="${k}" ${k === p.type ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
      <div class="grid2"><div class="field"><label>Material</label><input class="input" name="material" value="${esc(p.material)}"></div><div class="field"><label>Cuidados</label><input class="input" name="care" value="${esc(p.care)}"></div></div></div>
    <div class="box"><h3>Precio</h3><div class="grid2">
      <div class="field"><label>Precio (COP) *</label><input class="input" type="number" step="0.01" min="1" name="price" value="${p.price}" required></div>
      <div class="field"><label>Precio anterior (para mostrar oferta)</label><input class="input" type="number" step="0.01" name="old_price" value="${p.old_price || ''}"></div></div>
      <label class="chk"><input type="checkbox" name="featured" ${p.featured ? 'checked' : ''}> Destacar en inicio (★ Top)</label>
      <label class="chk"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> Visible en la tienda</label></div>
    <div class="box"><h3>Tallas</h3><div class="chips" id="sizeChips"></div>
      <div style="display:flex;gap:8px;margin-top:10px"><input class="input" id="newSize" placeholder="Otra talla (ej. 40)" style="max-width:200px"><button type="button" class="btn btn-sm" id="addSize">Agregar</button></div></div>
    <div class="box"><h3>Colores y foto de cada color</h3><div id="colorRows"></div><button type="button" class="btn btn-sm btn-ghost" id="addColor">+ Agregar color</button></div>
    <div class="box"><h3>Inventario por talla y color</h3><p class="note" style="margin-bottom:10px">Escribe cuántas piezas tienes de cada combinación. Las que estén en 0 se muestran como agotadas.</p><div id="matrix"></div></div>
  </div>
  <div><div class="box sticky-box"><h3>Fotos</h3><div class="preview-box" id="prev"></div>
    <p class="note" style="margin:8px 0">La foto principal es la del primer color. Agrega aquí fotos extra (espalda, detalles…) que se ven en todos los colores.</p>
    <div class="gal-edit" id="galEdit"></div>
    <label class="btn btn-sm btn-ghost btn-block" style="margin:8px 0">📷 Agregar fotos extra<input type="file" accept="image/*" multiple id="galFile" hidden></label>
    <div class="err" id="perr"></div><button class="btn btn-orange btn-block">💾 Guardar producto</button></div></div></form>`;
  const form = $('#pf');
  const prev = () => { const hex = colors[0]?.hex || '#151515'; $('#prev').style.cssText = tint(hex); $('#prev').innerHTML = productVisual({ image: p.image, type: form.type.value, name: form.name.value }, hex, colors[0]?.image); };
  const drawMatrix = () => {
    const tot = colors.reduce((a, c) => a + sizes.reduce((b, s) => b + (Number(variants[vkey(c.name, s)]) || 0), 0), 0);
    $('#matrix').innerHTML = `<div class="table-wrap"><table class="matrix"><tr><th>Color \\ Talla</th>${sizes.map(s => `<th>${esc(s)}</th>`).join('')}<th>Total</th></tr>
      ${colors.map(c => `<tr><td><span class="sw sw-sm" style="background:${c.hex}"></span> ${esc(c.name)}</td>${sizes.map(s => `<td><input class="input mx" type="number" min="0" data-v="${esc(vkey(c.name, s))}" value="${variants[vkey(c.name, s)] || 0}"></td>`).join('')}<td><b>${sizes.reduce((b, s) => b + (Number(variants[vkey(c.name, s)]) || 0), 0)}</b></td></tr>`).join('')}
      </table></div><p style="margin-top:8px"><b>Total: ${tot} piezas</b> · <button type="button" class="link" id="fillAll">Poner la misma cantidad en todo</button></p>`;
    $$('#matrix [data-v]').forEach(i => i.onchange = () => { variants[i.dataset.v] = Math.max(0, parseInt(i.value) || 0); drawMatrix(); });
    $('#fillAll').onclick = () => { const n = parseInt(prompt('¿Cuántas piezas por combinación?', '5')); if (n >= 0) { colors.forEach(c => sizes.forEach(s => variants[vkey(c.name, s)] = n)); drawMatrix(); } };
  };
  const drawSizes = () => {
    $('#sizeChips').innerHTML = [...new Set([...PRESET, ...sizes])].map(s => `<button type="button" class="chip ${sizes.includes(s) ? 'on' : ''}" data-s="${esc(s)}">${esc(s)}</button>`).join('');
    $$('#sizeChips .chip').forEach(b => b.onclick = () => { const s = b.dataset.s; sizes = sizes.includes(s) ? sizes.filter(x => x !== s) : [...sizes, s]; drawSizes(); drawMatrix(); });
  };
  const renameVariants = (oldN, newN) => { for (const k of Object.keys(variants)) if (k.startsWith(oldN + '|')) { variants[newN + k.slice(oldN.length)] = variants[k]; delete variants[k]; } };
  const drawColors = () => {
    $('#colorRows').innerHTML = colors.map((c, i) => `<div class="color-row"><input type="color" value="${c.hex}" data-ci="${i}" aria-label="Color"><input class="input" value="${esc(c.name)}" data-cn="${i}" placeholder="Nombre del color">
      <span class="tthumb" style="${tint(c.hex)};flex:none">${c.image ? `<img class="photo" src="${esc(c.image)}" alt="">` : '📷'}</span>
      <label class="btn btn-sm btn-ghost" style="margin:0">Foto<input type="file" accept="image/*" data-cf="${i}" hidden></label>
      ${c.image ? `<button type="button" class="btn btn-sm btn-ghost" data-cx="${i}">Quitar</button>` : ''}<button type="button" class="btn btn-sm btn-danger" data-cr="${i}" aria-label="Eliminar color">✕</button></div>`).join('');
    $$('[data-ci]').forEach(x => x.oninput = () => { colors[x.dataset.ci].hex = x.value; prev(); });
    $$('[data-cn]').forEach(x => x.onchange = () => { const c = colors[x.dataset.cn], n = x.value.trim() || c.name; renameVariants(c.name, n); c.name = n; drawMatrix(); });
    $$('[data-cf]').forEach(x => x.onchange = async () => { if (!x.files[0]) return; toast('Subiendo foto…'); try { colors[x.dataset.cf].image = await uploadImage(x.files[0]); drawColors(); prev(); } catch (e) { toast(e.message); } });
    $$('[data-cx]').forEach(x => x.onclick = () => { delete colors[x.dataset.cx].image; drawColors(); prev(); });
    $$('[data-cr]').forEach(x => x.onclick = () => { colors.splice(x.dataset.cr, 1); drawColors(); drawMatrix(); prev(); });
  };
  const drawGallery = () => {
    $('#galEdit').innerHTML = gallery.map((g, i) => `<div class="gal-item"><img src="${esc(g)}" alt=""><button type="button" data-g="${i}" aria-label="Quitar foto">✕</button></div>`).join('');
    $$('[data-g]').forEach(b => b.onclick = () => { gallery.splice(b.dataset.g, 1); drawGallery(); });
  };
  drawSizes(); drawColors(); drawMatrix(); drawGallery(); prev();
  form.type.onchange = prev;
  $('#addSize').onclick = () => { const v = $('#newSize').value.trim(); if (v && !sizes.includes(v)) { sizes.push(v); drawSizes(); drawMatrix(); } $('#newSize').value = ''; };
  $('#addColor').onclick = () => { colors.push({ name: 'Color ' + (colors.length + 1), hex: '#ff5a1f' }); drawColors(); drawMatrix(); };
  $('#galFile').onchange = async e => { toast('Subiendo fotos…'); for (const f of e.target.files) { try { gallery.push(await uploadImage(f)); } catch (er) { toast(er.message); } } drawGallery(); e.target.value = ''; };
  form.onsubmit = async e => {
    e.preventDefault();
    if (!sizes.length) return $('#perr').textContent = 'Selecciona al menos una talla';
    if (!colors.length) return $('#perr').textContent = 'Agrega al menos un color';
    if (new Set(colors.map(c => c.name)).size !== colors.length) return $('#perr').textContent = 'Dos colores tienen el mismo nombre';
    const fd = Object.fromEntries(new FormData(form));
    try {
      await api(isNew ? '/products' : '/products/' + id, { method: isNew ? 'POST' : 'PUT', body: { ...fd, featured: form.featured.checked, active: form.active.checked, sizes, colors, gallery, variants, image: p.image } });
      state.meta = null; toast('✔ Producto guardado'); location.hash = '#/admin/productos';
    } catch (err) { $('#perr').textContent = err.message; }
  };
}

async function adminOrders(am) {
  const orders = await api('/orders'), M = state.meta;
  am.innerHTML = `<div class="admin-head"><h1>Pedidos (${orders.length})</h1><button class="btn btn-yellow" id="xls">⬇ Exportar a Excel</button></div>
    <div class="chips" style="margin-bottom:14px"><button class="chip on" data-f="">Todos</button>${M.statuses.map(s => `<button class="chip" data-f="${s}">${s} (${orders.filter(o => o.status === s).length})</button>`).join('')}</div>
    <div class="table-wrap"><table><thead><tr><th>#</th><th>Fecha</th><th>Cliente</th><th>Artículos</th><th>Total</th><th>Pago</th><th>Estado</th><th></th></tr></thead><tbody>
    ${orders.map(o => `<tr data-s="${o.status}"><td><b>#${o.id}</b></td><td style="font-size:13px">${fdate(o.created_at)}</td><td>${esc(o.user_name)}<div class="note">${esc(o.user_email)}</div></td>
      <td>${o.items.reduce((a, b) => a + b.qty, 0)} pzas</td><td><b>${money(o.total)}</b>${o.coupon ? `<div class="note">🎟️ ${esc(o.coupon)}</div>` : ''}</td><td>${PAY[o.payment_method]?.[1] || ''}</td>
      <td><select class="input sel-sm" data-st="${o.id}" ${o.status === 'cancelado' ? 'disabled' : ''}>${M.statuses.map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
      <td><button class="btn btn-sm btn-ghost" data-view="${o.id}">Ver</button></td></tr>`).join('') || '<tr><td colspan="8">Sin pedidos aún.</td></tr>'}</tbody></table></div>`;
  $('#xls').onclick = () => downloadCSV(`pedidos-el-tejon-${new Date().toISOString().slice(0, 10)}.csv`, [
    ['Pedido', 'Fecha', 'Cliente', 'Correo', 'Teléfono', 'Dirección', 'Ciudad', 'C.P.', 'Productos', 'Piezas', 'Subtotal', 'Descuento', 'Cupón', 'Envío', 'Total', 'Pago', 'Estado', 'Guía'],
    ...orders.map(o => [o.id, o.created_at, o.user_name, o.user_email, o.address.phone, o.address.street, o.address.city, o.address.zip,
      o.items.map(i => `${i.qty}x ${i.name} (${i.size}/${i.color})`).join(' | '), o.items.reduce((a, b) => a + b.qty, 0), o.subtotal, o.discount, o.coupon, o.shipping, o.total, PAY[o.payment_method]?.[1] || o.payment_method, o.status, o.tracking])]);
  $$('[data-f]').forEach(b => b.onclick = () => { $$('[data-f]').forEach(x => x.classList.toggle('on', x === b)); $$('tbody tr[data-s]', am).forEach(r => r.hidden = b.dataset.f && r.dataset.s !== b.dataset.f); });
  const setStatus = async (id, status, tracking) => {
    if (status === 'cancelado' && !confirm('¿Cancelar el pedido? Las piezas regresan al inventario.')) return false;
    try { await api(`/orders/${id}/status`, { method: 'PUT', body: { status, tracking } }); toast(`Pedido #${id} → ${status} · se avisó al cliente por correo`); return true; } catch (e) { toast(e.message); return false; }
  };
  $$('[data-st]').forEach(s => s.onchange = async () => {
    let tracking;
    if (s.value === 'enviado') tracking = prompt('Número de guía (opcional):', '') ?? undefined;
    if (await setStatus(s.dataset.st, s.value, tracking)) viewAdmin('pedidos'); else viewAdmin('pedidos');
  });
  $$('[data-view]').forEach(b => b.onclick = () => {
    const o = orders.find(x => x.id == b.dataset.view), a = o.address;
    openModal(`<h2>Pedido #${o.id}</h2>${orderCard(o, true)}<div class="box"><h3 style="font-size:20px">Envío</h3><p>${esc(a.name)} · ${esc(a.phone)}<br>${esc(a.street)}${a.col ? ', ' + esc(a.col) : ''}<br>${esc(a.city)}, ${esc(a.state)} C.P. ${esc(a.zip)}<br><span class="note">${esc(a.ref)}</span></p>
      ${o.status !== 'cancelado' ? `<div style="display:flex;gap:8px;margin-top:10px"><input class="input" id="trk" placeholder="Número de guía" value="${esc(o.tracking)}"><button class="btn btn-sm" id="trkSave">Guardar guía</button></div>` : ''}</div>
      <div class="sum-row"><span>Subtotal</span><b>${money(o.subtotal)}</b></div>${o.discount ? `<div class="sum-row"><span>Descuento ${esc(o.coupon)}</span><b>-${money(o.discount)}</b></div>` : ''}<div class="sum-row"><span>Envío</span><b>${money(o.shipping)}</b></div><div class="sum-row sum-total"><span>Total</span><span>${money(o.total)}</span></div>`);
    if ($('#trkSave')) $('#trkSave').onclick = async () => { await api(`/orders/${o.id}/status`, { method: 'PUT', body: { status: o.status, tracking: $('#trk').value } }); toast('Guía guardada'); closeModal(); viewAdmin('pedidos'); };
  });
}

async function adminCoupons(am) {
  const list = await api('/coupons');
  am.innerHTML = `<h1>Cupones</h1><form class="box" id="cf"><h3>Nuevo cupón</h3><div class="grid3">
      <div class="field"><label>Código *</label><input class="input" name="code" placeholder="VERANO20" required style="text-transform:uppercase"></div>
      <div class="field"><label>Tipo</label><select class="input" name="type"><option value="percent">Porcentaje (%)</option><option value="fixed">Monto fijo ($)</option></select></div>
      <div class="field"><label>Valor *</label><input class="input" name="value" type="number" min="1" step="0.01" required></div>
      <div class="field"><label>Compra mínima ($)</label><input class="input" name="min_total" type="number" min="0" value="0"></div>
      <div class="field"><label>Usos máximos (0 = ilimitado)</label><input class="input" name="max_uses" type="number" min="0" value="0"></div>
      <div class="field"><label>Vence (opcional)</label><input class="input" name="expires" type="date"></div></div>
      <div class="err" id="cerr"></div><button class="btn btn-orange btn-sm">Crear cupón</button></form>
    <div class="table-wrap"><table><tr><th>Código</th><th>Descuento</th><th>Mínimo</th><th>Usos</th><th>Vence</th><th>Estado</th><th></th></tr>
    ${list.map(c => `<tr><td><b class="code">${esc(c.code)}</b></td><td>${c.type === 'percent' ? c.value + '%' : money(c.value)}</td><td>${c.min_total ? money(c.min_total) : '—'}</td><td>${c.uses}${c.max_uses ? ' / ' + c.max_uses : ''}</td><td>${c.expires || '—'}</td>
      <td><label class="switch"><input type="checkbox" data-act="${c.id}" ${c.active ? 'checked' : ''}><span></span></label></td><td><button class="btn btn-sm btn-danger" data-del="${c.id}" aria-label="Eliminar">✕</button></td></tr>`).join('') || '<tr><td colspan="7">Sin cupones.</td></tr>'}</table></div>`;
  $('#cf').onsubmit = async e => { e.preventDefault(); try { await api('/coupons', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); toast('✔ Cupón creado'); viewAdmin('cupones'); } catch (er) { $('#cerr').textContent = er.message; } };
  $$('[data-act]').forEach(i => i.onchange = async () => { await api('/coupons/' + i.dataset.act, { method: 'PUT', body: { active: i.checked } }); toast(i.checked ? 'Cupón activado' : 'Cupón desactivado'); });
  $$('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('¿Eliminar este cupón?')) return; await api('/coupons/' + b.dataset.del, { method: 'DELETE' }); viewAdmin('cupones'); });
}

async function adminReviews(am) {
  const list = await api('/reviews');
  am.innerHTML = `<h1>Reseñas (${list.length})</h1><div class="table-wrap"><table><tr><th>Producto</th><th>Cliente</th><th>Calificación</th><th>Comentario</th><th>Fecha</th><th></th></tr>
    ${list.map(r => `<tr><td><a class="link" href="#/producto/${r.product_id}">${esc(r.product_name)}</a></td><td>${esc(r.user_name)}</td><td>${stars(r.rating)}</td><td style="max-width:340px">${esc(r.comment) || '<span class="note">—</span>'}</td><td style="font-size:13px">${fdate(r.created_at)}</td>
      <td><button class="btn btn-sm btn-danger" data-del="${r.id}">Eliminar</button></td></tr>`).join('') || '<tr><td colspan="6">Aún no hay reseñas. Los clientes pueden opinar después de comprar.</td></tr>'}</table></div>`;
  $$('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('¿Eliminar esta reseña?')) return; await api('/reviews/' + b.dataset.del, { method: 'DELETE' }); toast('Reseña eliminada'); viewAdmin('resenas'); });
}

async function adminUsers(am) {
  const users = await api('/users'), isAdmin = can('*');
  const staff = users.filter(u => u.role !== 'cliente'), clients = users.filter(u => u.role === 'cliente');
  const roleSel = u => isAdmin && u.id !== state.user.id ? `<select class="input sel-sm" data-role="${u.id}">${Object.keys(ROLE_NAMES).map(r => `<option value="${r}" ${r === u.role ? 'selected' : ''}>${ROLE_NAMES[r]}</option>`).join('')}</select>` : `<span class="pill ${u.role !== 'cliente' ? 'on' : ''}">${esc(ROLE_NAMES[u.role] || u.role)}</span>`;
  am.innerHTML = `<div class="admin-head"><h1>Clientes y equipo</h1><button class="btn btn-yellow" id="xls">⬇ Exportar clientes</button></div>
    ${isAdmin ? `<form class="box" id="sf"><h3>+ Agregar miembro del equipo</h3><div class="grid2">
      <input class="input" name="name" placeholder="Nombre *" required><input class="input" name="email" type="email" placeholder="Correo *" required autocomplete="off">
      <input class="input" name="password" type="password" placeholder="Contraseña inicial (mín. 6) *" minlength="6" required autocomplete="new-password">
      <select class="input" name="role">${['ventas', 'inventario', 'admin'].map(r => `<option value="${r}">${ROLE_NAMES[r]}</option>`).join('')}</select></div>
      <div class="err" id="serr"></div><button class="btn btn-orange btn-sm" style="margin-top:6px">Crear acceso</button></form>` : ''}
    <h2 class="sub-h">Equipo (${staff.length})</h2>
    <div class="table-wrap"><table><tr><th>Nombre</th><th>Correo</th><th>Rol y permisos</th></tr>${staff.map(u => `<tr><td><b>${esc(u.name)}</b>${u.id === state.user.id ? ' <span class="note">(tú)</span>' : ''}</td><td>${esc(u.email)}</td><td>${roleSel(u)}</td></tr>`).join('')}</table></div>
    <h2 class="sub-h">Clientes (${clients.length})</h2>
    <div class="table-wrap"><table><tr><th>Nombre</th><th>Correo</th><th>Teléfono</th><th>Pedidos</th><th>Total comprado</th><th>Registro</th>${isAdmin ? '<th>Rol</th>' : ''}</tr>
    ${clients.map(u => `<tr><td><b>${esc(u.name)}</b></td><td>${esc(u.email)}</td><td>${esc(u.phone || '—')}</td><td>${u.orders}</td><td>${money(u.spent)}</td><td style="font-size:13px">${fdate(u.created_at)}</td>${isAdmin ? `<td>${roleSel(u)}</td>` : ''}</tr>`).join('')}</table></div>`;
  $('#xls').onclick = () => downloadCSV('clientes-el-tejon.csv', [['Nombre', 'Correo', 'Teléfono', 'Pedidos', 'Total comprado', 'Registro'], ...clients.map(u => [u.name, u.email, u.phone, u.orders, u.spent, u.created_at])]);
  if ($('#sf')) $('#sf').onsubmit = async e => { e.preventDefault(); try { await api('/users', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); toast('✔ Acceso creado'); viewAdmin('clientes'); } catch (er) { $('#serr').textContent = er.message; } };
  $$('[data-role]').forEach(s => s.onchange = async () => {
    if (!confirm(`¿Cambiar el rol a "${ROLE_NAMES[s.value]}"?`)) return viewAdmin('clientes');
    try { await api(`/users/${s.dataset.role}/role`, { method: 'PUT', body: { role: s.value } }); toast('Rol actualizado'); } catch (e) { toast(e.message); }
    viewAdmin('clientes');
  });
}

async function adminEmails(am) {
  const list = await api('/emails');
  am.innerHTML = `<h1>Correos enviados</h1>
    ${state.meta.emailLive ? '<p class="demo-note" style="background:#dcfce7;border-color:#1f9d55">✔ Envío real activado: los correos salen a los clientes.</p>' : '<p class="demo-note">✉️ <b>Modo demostración:</b> los correos se guardan aquí pero no se envían. Para enviarlos de verdad configura <code>RESEND_API_KEY</code> (ver PUBLICAR.md). Aquí también aparecen los enlaces de "recuperar contraseña".</p>'}
    <div class="table-wrap"><table><tr><th>Fecha</th><th>Para</th><th>Asunto</th><th>Estado</th><th></th></tr>
    ${list.map(m => `<tr><td style="font-size:13px">${fdate(m.created_at)}</td><td>${esc(m.to_email)}</td><td>${esc(m.subject)}</td><td><span class="pill ${m.status === 'enviado' ? 'on' : m.status === 'error' ? 'off' : ''}">${m.status}</span></td><td><button class="btn btn-sm btn-ghost" data-m="${m.id}">Ver</button></td></tr>`).join('') || '<tr><td colspan="5">Aún no hay correos.</td></tr>'}</table></div>`;
  $$('[data-m]').forEach(b => b.onclick = () => {
    const m = list.find(x => x.id == b.dataset.m);
    openModal(`<h2 style="font-size:24px">${esc(m.subject)}</h2><p class="note">Para: ${esc(m.to_email)}</p><iframe class="mail-frame" sandbox="allow-popups allow-popups-to-escape-sandbox" title="Vista previa del correo"></iframe>`);
    $('.mail-frame').srcdoc = `<base target="_blank">${m.html}`;
  });
}

async function adminSettings(am) {
  const s = (await loadMeta(true)).settings;
  const f = (k, label, ph = '', type = 'text') => `<div class="field"><label>${label}</label><input class="input" name="${k}" type="${type}" value="${esc(s[k])}" placeholder="${esc(ph)}"></div>`;
  am.innerHTML = `<h1>Portada y ajustes</h1><form id="stf">
    <div class="box"><h3>Portada</h3>${f('topbar', 'Barra superior (aviso)')}
      <div class="grid2">${f('hero_line1', 'Título línea 1')}${f('hero_word1', 'Palabra amarilla')}${f('hero_line2', 'Título línea 2')}${f('hero_word2', 'Palabra naranja')}</div>
      <div class="field"><label>Texto debajo del título</label><textarea class="input" name="hero_sub" rows="2">${esc(s.hero_sub)}</textarea></div>
      ${f('hero_tag', 'Etiqueta flotante', 'NUEVO DROP 🔥')}${f('marquee', 'Cinta amarilla (frases separadas por comas)')}
      <div class="grid2">${['hero_img1', 'hero_img2'].map((k, i) => `<div class="field"><label>Foto ${i ? 'secundaria' : 'principal'}</label><div class="img-pick"><img src="${esc(s[k])}" alt="" id="im_${k}" ${s[k] ? '' : 'hidden'}><input type="hidden" name="${k}" value="${esc(s[k])}">
        <label class="btn btn-sm btn-ghost">Cambiar<input type="file" accept="image/*" data-img="${k}" hidden></label><button type="button" class="btn btn-sm btn-ghost" data-noimg="${k}">Quitar</button></div></div>`).join('')}</div></div>
    <div class="box"><h3>Contacto y redes</h3><div class="grid2">${f('whatsapp', 'WhatsApp (con indicativo, ej. 573001234567)', '573001234567', 'tel')}${f('whatsapp_msg', 'Mensaje inicial de WhatsApp')}${f('instagram', 'Instagram (URL)', 'https://instagram.com/eltejon')}${f('facebook', 'Facebook (URL)', 'https://facebook.com/eltejon')}${f('store_email', 'Correo de la tienda', '', 'email')}</div></div>
    <div class="box"><h3>Envíos</h3><div class="grid2">${f('shipping_cost', 'Costo de envío ($)', '', 'number')}${f('free_from', 'Envío gratis desde ($)', '', 'number')}</div></div>
    <button class="btn btn-orange">💾 Guardar cambios</button> <a class="btn btn-ghost" href="#/" target="_blank">Ver portada</a></form>`;
  $$('[data-img]').forEach(i => i.onchange = async () => { if (!i.files[0]) return; toast('Subiendo foto…'); try { const url = await uploadImage(i.files[0]); $(`[name=${i.dataset.img}]`).value = url; const im = $('#im_' + i.dataset.img); im.src = url; im.hidden = false; } catch (e) { toast(e.message); } });
  $$('[data-noimg]').forEach(b => b.onclick = () => { $(`[name=${b.dataset.noimg}]`).value = ''; $('#im_' + b.dataset.noimg).hidden = true; });
  $('#stf').onsubmit = async e => { e.preventDefault(); try { await api('/settings', { method: 'PUT', body: Object.fromEntries(new FormData(e.target)) }); await loadMeta(true); toast('✔ Ajustes guardados'); } catch (er) { toast(er.message); } };
}
