/* EL TEJÓN 2 — cuentas: acceso, recuperar contraseña, mis pedidos, perfil y direcciones */
function viewLogin() {
  const next = new URLSearchParams(location.hash.split('?')[1] || '').get('next');
  let mode = 'login';
  app.innerHTML = `<div class="wrap"><div class="auth">
    <div class="auth-side"><h2>Únete a la <em>manada.</em></h2><p style="margin-top:14px;color:#cfcac0">Guarda tus pedidos, favoritos y direcciones. Compra más rápido.</p>
      <ul style="margin-top:18px;padding-left:18px;color:#cfcac0;font-size:14px"><li>Seguimiento de envíos</li><li>Favoritos en cualquier dispositivo</li><li>10% de descuento en tu primera compra</li></ul></div>
    <div class="auth-form"><div class="tabs"><button class="on" data-t="login">Iniciar sesión</button><button data-t="register">Crear cuenta</button></div>
      <form id="authForm"><div id="regFields" hidden><div class="field"><label>Nombre completo</label><input class="input" id="u_name" autocomplete="name"></div><div class="field"><label>Teléfono</label><input class="input" id="u_phone" autocomplete="tel"></div></div>
        <div class="field"><label>Correo electrónico</label><input class="input" id="u_email" type="email" autocomplete="email" required></div>
        <div class="field" id="passField"><label>Contraseña</label><input class="input" id="u_pass" type="password" autocomplete="current-password" minlength="6"></div>
        <div class="err" id="aerr"></div><button class="btn btn-orange btn-block" id="authBtn">Entrar</button></form>
      <p style="margin-top:14px;text-align:center"><button class="link" id="forgotBtn">¿Olvidaste tu contraseña?</button></p></div></div></div>`;
  const setMode = m => {
    mode = m; $$('.tabs button').forEach(x => x.classList.toggle('on', x.dataset.t === m));
    $('#regFields').hidden = m !== 'register'; $('#passField').hidden = m === 'forgot'; $('#aerr').textContent = '';
    $('#authBtn').textContent = { login: 'Entrar', register: 'Crear cuenta', forgot: 'Enviarme enlace' }[m];
  };
  $$('.tabs button').forEach(b => b.onclick = () => setMode(b.dataset.t));
  $('#forgotBtn').onclick = () => setMode('forgot');
  $('#authForm').onsubmit = async e => {
    e.preventDefault();
    try {
      if (mode === 'forgot') {
        await api('/auth/forgot', { method: 'POST', body: { email: $('#u_email').value } });
        $('#aerr').innerHTML = '<span style="color:var(--green)">✔ Si el correo está registrado, te enviamos un enlace para cambiar tu contraseña (válido 1 hora).</span>';
        return;
      }
      const body = { email: $('#u_email').value, password: $('#u_pass').value };
      if (mode === 'register') Object.assign(body, { name: $('#u_name').value, phone: $('#u_phone').value });
      await setSession(await api('/auth/' + mode, { method: 'POST', body }));
      toast(`¡Hola, ${state.user.name.split(' ')[0]}! 🦡`);
      location.hash = next ? '#/' + next : state.user.role !== 'cliente' ? '#/admin' : '#/cuenta';
    } catch (err) { $('#aerr').textContent = err.message; }
  };
}

function viewReset(token) {
  app.innerHTML = `<div class="wrap page" style="max-width:480px"><div class="box"><h3>🔑 Nueva contraseña</h3>
    <form id="rf"><div class="field"><label>Nueva contraseña</label><input class="input" type="password" id="np1" minlength="6" required autocomplete="new-password"></div>
    <div class="field"><label>Repítela</label><input class="input" type="password" id="np2" minlength="6" required autocomplete="new-password"></div>
    <div class="err" id="rerr"></div><button class="btn btn-orange btn-block">Guardar contraseña</button></form></div></div>`;
  $('#rf').onsubmit = async e => {
    e.preventDefault();
    if ($('#np1').value !== $('#np2').value) return $('#rerr').textContent = 'Las contraseñas no coinciden';
    try { await setSession(await api('/auth/reset', { method: 'POST', body: { token, password: $('#np1').value } })); toast('✔ Contraseña actualizada'); location.hash = '#/cuenta'; }
    catch (er) { $('#rerr').textContent = er.message; }
  };
}

function orderCard(o, admin = false) {
  const steps = ['pendiente', 'pagado', 'enviado', 'entregado'], idx = steps.indexOf(o.status);
  return `<div class="order"><div class="order-head"><div><b style="font-size:18px">Pedido #${o.id}</b> <span class="note">· ${fdate(o.created_at)}</span>
    ${admin ? `<div class="note">${esc(o.user_name)} · ${esc(o.user_email)}</div>` : ''}</div>
    <div style="display:flex;gap:10px;align-items:center"><span class="status st-${o.status}">${o.status}</span><b>${money(o.total)}</b></div></div>
    <div class="order-items">${o.items.map(i => `<a class="oi" href="#/producto/${i.id}"><span class="cart-thumb" style="${tint(i.hex)}">${productVisual(i, i.hex)}</span><span>${i.qty}× ${esc(i.name)}<br><span class="note">${esc(i.size)} · ${esc(i.color)}</span></span></a>`).join('')}</div>
    ${o.status === 'cancelado' ? '' : `<div class="track">${steps.map((s, i) => `<div class="${i <= idx ? 'done' : ''}">${s}</div>`).join('')}</div>`}
    ${o.tracking ? `<div class="tracking">🚚 Número de guía: <b>${esc(o.tracking)}</b></div>` : ''}
    <div class="note" style="margin-top:8px">Pago: ${PAY[o.payment_method]?.[1] || o.payment_method}${o.coupon ? ` · Cupón ${esc(o.coupon)} (-${money(o.discount)})` : ''} · Envío a: ${esc(o.address.street)}, ${esc(o.address.city)} ${esc(o.address.zip)}</div>
    ${!admin && ['pendiente', 'pagado'].includes(o.status) ? `<button class="btn btn-sm btn-ghost" style="margin-top:10px" data-cancel="${o.id}">Cancelar pedido</button>` : ''}
    ${!admin && o.status === 'entregado' ? `<a class="btn btn-sm btn-yellow" style="margin-top:10px" href="#/producto/${o.items[0].id}">⭐ Opinar sobre tu compra</a>` : ''}</div>`;
}

async function viewAccount(tab = 'pedidos') {
  if (!state.user) { location.hash = '#/login'; return; }
  const u = state.user;
  const tabs = [['pedidos', '📦 Mis pedidos'], ['perfil', '👤 Perfil'], ['direcciones', '📍 Direcciones'], ['favoritos', '❤️ Favoritos']];
  app.innerHTML = `<div class="wrap page"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:20px">
    <div><h1 class="page-title" style="margin:0">Hola, ${esc(u.name.split(' ')[0])} 🦡</h1><span class="note">${esc(u.email)}</span></div>
    <div style="display:flex;gap:8px">${u.role !== 'cliente' ? '<a class="btn btn-sm btn-yellow" href="#/admin">Panel admin</a>' : ''}<button class="btn btn-sm btn-ghost" id="lo">Cerrar sesión</button></div></div>
    <div class="subtabs">${tabs.map(([k, n]) => `<a href="#/cuenta/${k}" class="${k === tab ? 'on' : ''}">${n}</a>`).join('')}</div><div id="acc"></div></div>`;
  $('#lo').onclick = logout;
  const box = $('#acc');
  if (tab === 'favoritos') { location.hash = '#/favoritos'; return; }
  if (tab === 'pedidos') {
    const orders = await api('/orders/mine');
    box.innerHTML = orders.length ? orders.map(o => orderCard(o)).join('') : `<div class="empty"><div class="big">📦</div><p>Aún no tienes pedidos.</p><a class="btn btn-orange" style="margin-top:14px" href="#/catalogo">Empezar a comprar</a></div>`;
    $$('[data-cancel]').forEach(b => b.onclick = async () => {
      if (!confirm('¿Cancelar este pedido?')) return;
      try { await api(`/orders/${b.dataset.cancel}/cancel`, { method: 'POST' }); toast('Pedido cancelado'); viewAccount('pedidos'); } catch (e) { toast(e.message); }
    });
  }
  if (tab === 'perfil') {
    box.innerHTML = `<div class="grid2" style="align-items:start"><form class="box" id="pf1"><h3>Mis datos</h3>
      <div class="field"><label>Nombre</label><input class="input" id="p_name" value="${esc(u.name)}" required></div>
      <div class="field"><label>Teléfono</label><input class="input" id="p_phone" value="${esc(u.phone || '')}"></div>
      <div class="field"><label>Correo</label><input class="input" value="${esc(u.email)}" disabled></div>
      <button class="btn btn-orange btn-sm">Guardar</button></form>
      <form class="box" id="pf2"><h3>Cambiar contraseña</h3>
      <div class="field"><label>Contraseña actual</label><input class="input" type="password" id="p_cur" autocomplete="current-password" required></div>
      <div class="field"><label>Nueva contraseña</label><input class="input" type="password" id="p_new" minlength="6" autocomplete="new-password" required></div>
      <div class="err" id="perr"></div><button class="btn btn-sm">Cambiar contraseña</button></form></div>`;
    $('#pf1').onsubmit = async e => { e.preventDefault(); try { state.user = (await api('/me', { method: 'PUT', body: { name: $('#p_name').value, phone: $('#p_phone').value } })).user; updateHeader(); toast('✔ Datos guardados'); } catch (er) { toast(er.message); } };
    $('#pf2').onsubmit = async e => { e.preventDefault(); try { await api('/me', { method: 'PUT', body: { current_password: $('#p_cur').value, new_password: $('#p_new').value } }); toast('✔ Contraseña cambiada'); e.target.reset(); $('#perr').textContent = ''; } catch (er) { $('#perr').textContent = er.message; } };
  }
  if (tab === 'direcciones') {
    const addrs = [...(u.addresses || [])];
    const save = async () => { state.user = (await api('/me', { method: 'PUT', body: { addresses: addrs } })).user; viewAccount('direcciones'); };
    box.innerHTML = `<div class="addr-grid">${addrs.map((a, i) => `<div class="box addr"><b>${esc(a.alias || 'Dirección ' + (i + 1))}</b>${i === 0 ? ' <span class="pill on">Principal</span>' : ''}
      <p>${esc(a.name)} · ${esc(a.phone)}<br>${esc(a.street)}${a.col ? ', ' + esc(a.col) : ''}<br>${esc(a.city)}${a.state ? ', ' + esc(a.state) : ''} C.P. ${esc(a.zip)}</p>
      <div class="row-actions">${i ? `<button class="btn btn-sm btn-ghost" data-main="${i}">Hacer principal</button>` : ''}<button class="btn btn-sm btn-danger" data-del="${i}">Eliminar</button></div></div>`).join('')}
      <form class="box" id="naf"><h3 style="font-size:20px">+ Nueva dirección</h3>
        <div class="field"><label>Alias</label><input class="input" name="alias" placeholder="Casa, Oficina..."></div>
        <div class="grid2"><input class="input" name="name" placeholder="Nombre *" value="${esc(u.name)}" required><input class="input" name="phone" placeholder="Teléfono *" value="${esc(u.phone || '')}" required></div>
        <input class="input" name="street" placeholder="Calle y número *" required style="margin:10px 0">
        <div class="grid2"><input class="input" name="col" placeholder="Colonia"><input class="input" name="city" placeholder="Ciudad *" required></div>
        <div class="grid2" style="margin-top:10px"><input class="input" name="state" placeholder="Estado"><input class="input" name="zip" placeholder="C.P. *" pattern="\\d{5}" maxlength="5" required></div>
        <button class="btn btn-orange btn-sm" style="margin-top:12px">Guardar dirección</button></form></div>`;
    $('#naf').onsubmit = e => { e.preventDefault(); addrs.push(Object.fromEntries(new FormData(e.target))); save(); };
    $$('[data-del]').forEach(b => b.onclick = () => { addrs.splice(b.dataset.del, 1); save(); });
    $$('[data-main]').forEach(b => b.onclick = () => { addrs.unshift(addrs.splice(b.dataset.main, 1)[0]); save(); });
  }
}
