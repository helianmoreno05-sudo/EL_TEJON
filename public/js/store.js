/* EL TEJÓN 2 — vistas de la tienda */
function productCard(p) {
  const off = p.old_price && p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0;
  const hex = p.colors[0]?.hex || '#151515';
  return `<a class="card" href="#/producto/${p.id}">
    <div class="card-img" style="${tint(hex)}">${productVisual(p, hex, p.colors[0]?.image)}
      <div class="tags">${off ? `<span class="tg tg-sale">-${off}%</span>` : ''}${p.featured ? '<span class="tg tg-new">Top</span>' : ''}
      ${p.stock === 0 ? '<span class="tg tg-out">Agotado</span>' : p.stock < 10 ? '<span class="tg tg-low">Últimas piezas</span>' : ''}</div>
      <button class="heart ${state.wish.has(p.id) ? 'on' : ''}" data-wish="${p.id}" aria-label="Guardar en favoritos">♥</button>
    </div>
    <div class="card-body">
      <span class="card-cat">${esc(p.category)} · ${esc(p.gender)}</span>
      <span class="card-name">${esc(p.name)}</span>
      ${p.rating.n ? `<span class="rating-line">${stars(p.rating.avg, 13)} <small>${p.rating.avg} (${p.rating.n})</small></span>` : ''}
      <div class="price"><b>${money(p.price)}</b>${off ? `<s>${money(p.old_price)}</s>` : ''}</div>
      <div class="swatches">${p.colors.map(c => `<span class="sw" style="background:${c.hex}" title="${esc(c.name)}"></span>`).join('')}</div>
      <span class="card-sizes">Tallas: ${p.sizes.map(esc).join(' · ')}</span>
    </div></a>`;
}

const SIZE_GUIDE = `<h2>Guía de tallas</h2>
  <p class="note" style="margin-bottom:14px">Medidas del cuerpo en centímetros. Si estás entre dos tallas, elige la mayor.</p>
  <div class="table-wrap"><table><tr><th>Talla</th><th>Pecho</th><th>Cintura</th><th>Cadera</th><th>Equivale</th></tr>
  <tr><td><b>XS</b></td><td>80–84</td><td>62–66</td><td>86–90</td><td>CH</td></tr><tr><td><b>S</b></td><td>85–90</td><td>67–72</td><td>91–96</td><td>CH</td></tr>
  <tr><td><b>M</b></td><td>91–97</td><td>73–80</td><td>97–102</td><td>M</td></tr><tr><td><b>L</b></td><td>98–105</td><td>81–88</td><td>103–108</td><td>G</td></tr>
  <tr><td><b>XL</b></td><td>106–113</td><td>89–97</td><td>109–115</td><td>XG</td></tr><tr><td><b>XXL</b></td><td>114–122</td><td>98–106</td><td>116–122</td><td>XXG</td></tr></table></div>
  <h3 style="font-size:20px;margin:18px 0 10px">Pantalones (talla = cintura en pulgadas)</h3>
  <div class="table-wrap"><table><tr><th>Talla</th><th>28</th><th>30</th><th>32</th><th>34</th><th>36</th><th>38</th></tr><tr><td><b>Cintura (cm)</b></td><td>71</td><td>76</td><td>81</td><td>86</td><td>91</td><td>97</td></tr></table></div>
  <p class="note" style="margin-top:14px">📏 Pecho: parte más ancha. Cintura: parte más angosta. Cadera: parte más ancha de los glúteos.</p>`;
const sizeGuide = () => openModal(SIZE_GUIDE);

async function viewHome() {
  await loadMeta();
  const s = S();
  const [featured, sale, best] = await Promise.all([api('/products?featured=1'), api('/products?sale=1'), api('/products?sort=rating')]);
  // Categorías reales: cada una usa la foto de su primer producto
  const all = await api('/products');
  const cats = state.meta.categories.map(n => { const p = all.find(x => x.category === n); return { n, p, c: p?.colors[0] }; }).filter(x => x.p);
  const words = (s.marquee || '').split(',').map(w => w.trim()).filter(Boolean).flatMap(w => [w, '★']);
  const rated = best.filter(p => p.rating.n).slice(0, 4);
  app.innerHTML = `
  <section class="hero"><div class="wrap hero-in">
    <div><h1>${esc(s.hero_line1)} <em>${esc(s.hero_word1)}</em><br>${esc(s.hero_line2)} <span class="o">${esc(s.hero_word2)}</span></h1>
      <p>${esc(s.hero_sub)}</p>
      <div class="hero-ctas"><a class="btn btn-orange" href="#/catalogo">Comprar ahora →</a>${sale.length ? '<a class="btn btn-ghost" href="#/catalogo?sale=1">Ver ofertas</a>' : '<a class="btn btn-ghost" href="#/catalogo?category=Conjuntos">Ver conjuntos</a>'}</div></div>
    <div class="hero-art"><div class="blob"></div>
      ${s.hero_img1 ? `<img class="hero-photo" src="${esc(s.hero_img1)}" alt="">` : `<div class="garment">${garmentSVG('sudadera', '#151515')}</div>`}
      ${s.hero_img2 ? `<img class="hero-photo b" src="${esc(s.hero_img2)}" alt="">` : ''}
      ${s.hero_tag ? `<span class="tag" style="top:6%;right:0">${esc(s.hero_tag)}</span>` : ''}</div>
  </div></section>
  ${words.length ? `<div class="marquee"><div>${[...words, ...words, ...words, ...words].map(w => `<span>${esc(w)}</span>`).join('')}</div></div>` : ''}
  <section class="section"><div class="wrap">
    <div class="section-head"><h2>Compra por categoría</h2></div>
    <div class="cats">${cats.map(({ n, p, c }) => `<a class="cat" href="#/catalogo?category=${encodeURIComponent(n)}"><span class="cat-img" style="${tint(c.hex)}">${productVisual(p, c.hex, c.image)}</span>${esc(n)}</a>`).join('')}</div>
  </div></section>
  <section class="section" style="padding-top:0"><div class="wrap">
    <div class="section-head"><h2>Lo más top 🔥</h2><a class="btn btn-sm btn-ghost" href="#/catalogo">Ver todo →</a></div>
    <div class="products">${featured.slice(0, 8).map(productCard).join('')}</div>
  </div></section>
  ${sale.length ? `<section class="section" style="background:var(--ink)"><div class="wrap">
    <div class="section-head"><h2 style="color:var(--yellow)">Ofertas salvajes</h2><a class="btn btn-sm btn-yellow" href="#/catalogo?sale=1">Ver ofertas →</a></div>
    <div class="products">${sale.slice(0, 4).map(productCard).join('')}</div></div></section>` : ''}
  ${rated.length ? `<section class="section"><div class="wrap"><div class="section-head"><h2>Mejor calificados ⭐</h2></div><div class="products">${rated.map(productCard).join('')}</div></div></section>` : ''}
  <section class="section"><div class="wrap perks">
    <div class="perk"><i>🚚</i><b>Envío gratis</b><span>En compras desde ${money(state.meta.shippingFreeFrom)}. Entrega en 3–5 días hábiles.</span></div>
    <div class="perk"><i>🔄</i><b>Cambios fáciles</b><span>30 días para cambios y devoluciones.</span></div>
    <div class="perk"><i>🔒</i><b>Pago seguro</b><span>Tarjeta, PayPal, Mercado Pago, SPEI, OXXO o contra entrega.</span></div>
    <div class="perk"><i>🎟️</i><b>Cupón de bienvenida</b><span>Crea tu cuenta y usa <b>TEJON10</b> en tu primera compra.</span></div>
  </div></section>`;
}

const filterState = () => Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || '').entries());
async function viewCatalog() {
  const M = await loadMeta(), f = filterState();
  const sel = k => (f[k] || '').split(',').filter(Boolean);
  const setF = (k, v) => {
    const n = { ...filterState() }; if (v === '' || v == null || (Array.isArray(v) && !v.length)) delete n[k]; else n[k] = Array.isArray(v) ? v.join(',') : v;
    location.hash = '#/catalogo' + (Object.keys(n).length ? '?' + new URLSearchParams(n) : '');
  };
  const toggle = (k, v) => { const s = sel(k); setF(k, s.includes(v) ? s.filter(x => x !== v) : [...s, v]); };
  const list = await api('/products?' + new URLSearchParams(f));
  const title = f.q ? `“${esc(f.q)}”` : f.sale ? 'Ofertas' : sel('gender').length === 1 ? esc(sel('gender')[0]) : sel('category').length === 1 ? esc(sel('category')[0]) : 'Catálogo';
  app.innerHTML = `<div class="wrap catalog">
    <aside class="filters" id="filters">
      <h3>Filtros <button id="clearF">Limpiar todo</button></h3>
      <div class="fgroup"><h4>Categoría</h4>${M.categories.map(c => `<label class="chk"><input type="checkbox" data-k="category" value="${esc(c)}" ${sel('category').includes(c) ? 'checked' : ''}>${esc(c)}</label>`).join('')}</div>
      <div class="fgroup"><h4>Para</h4>${M.genders.map(c => `<label class="chk"><input type="checkbox" data-k="gender" value="${esc(c)}" ${sel('gender').includes(c) ? 'checked' : ''}>${esc(c)}</label>`).join('')}</div>
      <div class="fgroup"><h4>Talla disponible</h4><div class="chips">${M.sizes.map(s => `<button class="chip ${sel('size').includes(s) ? 'on' : ''}" data-k="size" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>
      <div class="fgroup"><h4>Color disponible</h4><div class="chips">${M.colors.map(c => `<button class="color-chip ${sel('color').includes(c.name) ? 'on' : ''}" style="background:${c.hex}" title="${esc(c.name)}" aria-label="${esc(c.name)}" data-k="color" data-v="${esc(c.name)}"></button>`).join('')}</div></div>
      <div class="fgroup"><h4>Precio (COP)</h4><div class="range"><input class="input" type="number" id="fmin" placeholder="Mín" value="${esc(f.min || '')}"><input class="input" type="number" id="fmax" placeholder="Máx" value="${esc(f.max || '')}"></div><button class="btn btn-sm btn-block" style="margin-top:8px" id="applyPrice">Aplicar</button></div>
      <div class="fgroup"><label class="chk"><input type="checkbox" id="fsale" ${f.sale ? 'checked' : ''}>Solo ofertas</label><label class="chk"><input type="checkbox" id="fstock" ${f.instock ? 'checked' : ''}>Solo disponibles</label></div>
    </aside>
    <div>
      <div class="toolbar"><div><h1>${title}</h1><span class="note">${list.length} producto${list.length === 1 ? '' : 's'}</span></div>
        <div style="display:flex;gap:8px"><button class="btn btn-sm btn-ghost filter-toggle" id="ftoggle">⚙ Filtros</button>
        <select class="input" id="sort" style="width:auto"><option value="">Más recientes</option>${[['price_asc', 'Precio: menor a mayor'], ['price_desc', 'Precio: mayor a menor'], ['rating', 'Mejor calificados'], ['name', 'Nombre A–Z']].map(([v, n]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
      ${list.length ? `<div class="products">${list.map(productCard).join('')}</div>` : `<div class="empty"><div class="big">🦡</div><h2>Nada por aquí</h2><p>Prueba quitando algunos filtros.</p></div>`}
    </div></div>`;
  $$('#filters input[data-k]').forEach(i => i.onchange = () => toggle(i.dataset.k, i.value));
  $$('#filters [data-v]').forEach(b => b.onclick = () => toggle(b.dataset.k, b.dataset.v));
  $('#applyPrice').onclick = () => { const n = { ...filterState() }; ['min', 'max'].forEach(k => { const v = $('#f' + k).value; v ? n[k] = v : delete n[k]; }); location.hash = '#/catalogo?' + new URLSearchParams(n); };
  $('#fsale').onchange = e => setF('sale', e.target.checked ? '1' : '');
  $('#fstock').onchange = e => setF('instock', e.target.checked ? '1' : '');
  $('#sort').onchange = e => setF('sort', e.target.value);
  $('#clearF').onclick = () => location.hash = '#/catalogo';
  $('#ftoggle').onclick = () => $('#filters').classList.toggle('open');
}

async function viewProduct(id) {
  await loadMeta();
  const p = await api('/products/' + id);
  let color = p.colors.find(c => p.sizes.some(s => p.variants[vkey(c.name, s)] > 0)) || p.colors[0], size = null, qty = 1, imgIdx = 0;
  const off = p.old_price && p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0;
  const related = (await api('/products?category=' + encodeURIComponent(p.category))).filter(x => x.id !== p.id).slice(0, 4);
  const shareUrl = DEMO ? `${location.origin}${location.pathname}#/producto/${p.id}` : `${location.origin}/p/${p.id}`;
  const avail = (c, s) => p.variants[vkey(c.name, s)] || 0;
  app.innerHTML = `<div class="wrap pdp">
    <div class="gallery"><div class="pdp-img" id="pimg"></div><div class="thumbs" id="thumbs"></div><p class="note" style="text-align:center;margin-top:6px">🔍 Pasa el mouse sobre la foto para ampliar</p></div>
    <div>
      <div class="crumbs"><a href="#/">Inicio</a> / <a href="#/catalogo?category=${encodeURIComponent(p.category)}">${esc(p.category)}</a> / ${esc(p.name)}</div>
      <span class="card-cat">${esc(p.gender)} · ${TYPES[p.type] || ''}</span>
      <div style="display:flex;justify-content:space-between;gap:10px;align-items:start"><h1>${esc(p.name)}</h1>
        <button class="heart heart-lg ${state.wish.has(p.id) ? 'on' : ''}" data-wish="${p.id}" aria-label="Guardar en favoritos">♥</button></div>
      <a href="#reviews" class="rating-line" style="margin-bottom:8px">${stars(p.rating.avg, 16)} <small>${p.rating.n ? `${p.rating.avg} · ${p.rating.n} opinion${p.rating.n === 1 ? '' : 'es'}` : 'Sin opiniones aún'}</small></a>
      <div class="price"><b>${money(p.price)}</b>${off ? `<s>${money(p.old_price)}</s><span class="off">AHORRAS ${off}%</span>` : ''}</div>
      <p class="note">o paga a cuotas con tu tarjeta · IVA incluido</p>
      <p style="margin-top:14px">${esc(p.description)}</p>
      <div class="opt"><div class="opt-head"><b>Color: <span id="cname"></span></b></div>
        <div class="chips">${p.colors.map((c, i) => `<button class="color-btn" style="background:${c.hex}" title="${esc(c.name)}" aria-label="${esc(c.name)}" data-i="${i}"></button>`).join('')}</div></div>
      <div class="opt"><div class="opt-head"><b>Talla: <span id="sname">elige una</span></b><button class="link" id="guide">📏 Guía de tallas</button></div><div class="chips" id="sizes"></div></div>
      <div class="opt"><div class="opt-head"><b>Cantidad</b></div>
        <div class="buy-row"><div class="qty"><button id="qm" aria-label="Menos">−</button><span id="qv">1</span><button id="qp" aria-label="Más">+</button></div>
        <button class="btn btn-orange" id="add">🛒 Agregar al carrito</button></div>
        <div class="stock" id="stockMsg"></div></div>
      <div class="share"><span>Compartir:</span>
        <a class="share-btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Mira esto en EL TEJÓN: ${p.name} ${shareUrl}`)}">WhatsApp</a>
        <a class="share-btn fb" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}">Facebook</a>
        <button class="share-btn" id="copyLink">🔗 Copiar enlace</button>
        ${waLink() ? `<a class="share-btn wa-ask" target="_blank" rel="noopener" href="${waLink(`¡Hola! Tengo una duda sobre: ${p.name} (${shareUrl})`)}">💬 Preguntar por WhatsApp</a>` : ''}</div>
      <div class="mini-perks"><div>🚚 Envío gratis +${money(state.meta.shippingFreeFrom).replace(' COP', '')}</div><div>🔄 30 días de cambio</div><div>🔒 Pago seguro</div></div>
      <div class="info-list">
        <details open><summary>Detalles del producto</summary><ul><li><b>Material:</b> ${esc(p.material || '—')}</li><li><b>Tallas:</b> ${p.sizes.map(esc).join(', ')}</li><li><b>Colores:</b> ${p.colors.map(c => esc(c.name)).join(', ')}</li><li><b>SKU:</b> TJ-${String(p.id).padStart(4, '0')}</li></ul></details>
        <details><summary>Cuidados</summary><p>${esc(p.care || 'Lavar en frío con colores similares.')}</p></details>
        <details><summary>Envíos</summary><p>Envío estándar 3–5 días hábiles: ${money(state.meta.shippingCost)}. Gratis desde ${money(state.meta.shippingFreeFrom)}.</p></details>
        <details><summary>Cambios y devoluciones</summary><p>30 días naturales para cambiar talla o color o pedir reembolso. La prenda debe estar sin usar y con etiquetas.</p></details>
      </div>
    </div></div>
    <section class="section" id="reviews" style="padding-top:10px"><div class="wrap"><div class="section-head"><h2>Opiniones</h2></div><div id="revBox"><p class="note">Cargando…</p></div></div></section>
    ${related.length ? `<section class="section" style="padding-top:10px"><div class="wrap"><div class="section-head"><h2>También te puede gustar</h2></div><div class="products">${related.map(productCard).join('')}</div></div></section>` : ''}`;

  const images = () => [color.image || p.image || null, ...p.gallery];
  const paintImg = () => {
    const imgs = images(), src = imgs[imgIdx] ?? imgs[0];
    $('#pimg').style.cssText = tint(color.hex);
    $('#pimg').innerHTML = src ? `<img class="photo zoomable" src="${esc(src)}" alt="${esc(p.name)}">` : garmentSVG(p.type, color.hex);
    $('#thumbs').innerHTML = imgs.length > 1 ? imgs.map((s, i) => `<button class="thumb ${i === imgIdx ? 'on' : ''}" data-t="${i}" style="${tint(color.hex)}">${s ? `<img src="${esc(s)}" alt="">` : garmentSVG(p.type, color.hex)}</button>`).join('') : '';
    $$('#thumbs [data-t]').forEach(b => b.onclick = () => { imgIdx = Number(b.dataset.t); paintImg(); });
  };
  const box = $('#pimg');
  box.onmousemove = e => { const im = $('img.zoomable', box); if (!im) return; const r = box.getBoundingClientRect(); im.style.transformOrigin = `${(e.clientX - r.left) / r.width * 100}% ${(e.clientY - r.top) / r.height * 100}%`; im.style.transform = 'scale(2)'; };
  box.onmouseleave = () => { const im = $('img.zoomable', box); if (im) im.style.transform = ''; };
  const paintSizes = () => {
    $('#sizes').innerHTML = p.sizes.map(s => { const n = avail(color, s); return `<button class="size-btn ${s === size ? 'on' : ''} ${n ? '' : 'out'}" data-s="${esc(s)}" ${n ? '' : 'disabled'} title="${n ? n + (n === 1 ? ' disponible' : ' disponibles') : 'Agotado en este color'}">${esc(s)}</button>`; }).join('');
    $$('#sizes .size-btn').forEach(b => b.onclick = () => { size = b.dataset.s; qty = 1; $('#qv').textContent = 1; $('#sname').textContent = size; $('#sname').style.color = ''; paintSizes(); paintStock(); });
  };
  const paintStock = () => {
    const total = p.sizes.reduce((a, s) => a + avail(color, s), 0), n = size ? avail(color, size) : total, el = $('#stockMsg');
    el.className = 'stock ' + (n === 0 ? 'out' : n < 5 ? 'low' : 'ok');
    el.textContent = !total ? `✕ ${color.name} está agotado en todas las tallas` : !size ? `✔ ${total} piezas disponibles en ${color.name}` : n === 0 ? '✕ Agotado' : n === 1 ? `⚡ ¡Última pieza en talla ${size}!` : n < 5 ? `⚡ ¡Solo quedan ${n} en talla ${size}!` : `✔ En existencia (${n}) — listo para enviar`;
    $('#add').disabled = !total;
  };
  const paintColor = () => {
    $('#cname').textContent = color.name;
    $$('.color-btn').forEach(b => b.classList.toggle('on', p.colors[b.dataset.i] === color));
    if (size && !avail(color, size)) { size = null; $('#sname').textContent = 'elige una'; }
    imgIdx = 0; paintImg(); paintSizes(); paintStock();
  };
  paintColor();
  $$('.color-btn').forEach(b => b.onclick = () => { color = p.colors[b.dataset.i]; paintColor(); });
  $('#qm').onclick = () => { qty = Math.max(1, qty - 1); $('#qv').textContent = qty; };
  $('#qp').onclick = () => { const max = size ? avail(color, size) : 99; if (qty < max) qty++; else toast(max === 1 ? 'Solo hay 1 disponible' : `Máximo ${max} disponibles`); $('#qv').textContent = qty; };
  $('#guide').onclick = sizeGuide;
  $('#copyLink').onclick = () => { navigator.clipboard?.writeText(shareUrl).then(() => toast('🔗 Enlace copiado'), () => toast(shareUrl)); };
  $('#add').onclick = () => { if (!size) { toast('👆 Elige una talla primero'); $('#sname').style.color = 'var(--red)'; return; } addToCart(p, size, color, qty); };
  renderReviews(p);
}

async function renderReviews(p) {
  const { reviews, canReview, loggedIn } = await api(`/products/${p.id}/reviews`);
  const mine = reviews.find(r => r.mine);
  const dist = [5, 4, 3, 2, 1].map(n => [n, reviews.filter(r => r.rating === n).length]);
  let rating = mine?.rating || 5;
  $('#revBox').innerHTML = `<div class="reviews">
    <div class="rev-summary"><b class="big-num">${p.rating.avg || '—'}</b>${stars(p.rating.avg, 20)}<p class="note">${reviews.length} opinion${reviews.length === 1 ? '' : 'es'}</p>
      ${dist.map(([n, c]) => `<div class="rev-bar"><span>${n}★</span><div><i style="width:${reviews.length ? c / reviews.length * 100 : 0}%"></i></div><span>${c}</span></div>`).join('')}</div>
    <div>
      ${canReview ? `<form class="box" id="revForm"><h3 style="font-size:22px">${mine ? 'Edita tu opinión' : 'Escribe tu opinión'}</h3>
        <div class="star-pick" id="starPick">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-r="${i}">★</button>`).join('')}</div>
        <textarea class="input" id="revText" rows="3" maxlength="800" placeholder="¿Qué te pareció la talla, la tela, el color?">${esc(mine?.comment || '')}</textarea>
        <button class="btn btn-orange btn-sm" style="margin-top:10px">Publicar opinión</button></form>`
      : `<p class="note box">${loggedIn ? '⭐ Podrás opinar cuando compres este producto.' : '⭐ <a class="link" href="#/login">Inicia sesión</a> y compra este producto para dejar tu opinión.'}</p>`}
      ${reviews.length ? reviews.map(r => `<div class="review"><div class="review-head"><b>${esc(r.name)}</b> ${stars(r.rating)} <span class="note">· ${fdate(r.created_at)}</span> <span class="verified">✔ Compra verificada</span></div>
        ${r.comment ? `<p>${esc(r.comment)}</p>` : ''}${r.mine ? `<button class="rm" data-delrev="${r.id}">Eliminar mi opinión</button>` : ''}</div>`).join('') : '<p class="note">Aún no hay opiniones. ¡Sé el primero!</p>'}
    </div></div>`;
  const paintStars = () => $$('#starPick button').forEach(b => b.classList.toggle('on', Number(b.dataset.r) <= rating));
  if (canReview) {
    paintStars();
    $$('#starPick button').forEach(b => b.onclick = () => { rating = Number(b.dataset.r); paintStars(); });
    $('#revForm').onsubmit = async e => {
      e.preventDefault();
      try { await api(`/products/${p.id}/reviews`, { method: 'POST', body: { rating, comment: $('#revText').value } }); toast('¡Gracias por tu opinión!'); viewProduct(p.id); }
      catch (er) { toast(er.message); }
    };
  }
  $$('[data-delrev]').forEach(b => b.onclick = async () => { if (!confirm('¿Eliminar tu opinión?')) return; await api('/reviews/' + b.dataset.delrev, { method: 'DELETE' }); viewProduct(p.id); });
}

async function viewCart() {
  await loadMeta(); await refreshCoupon();
  if (!state.cart.length) {
    app.innerHTML = `<div class="wrap page"><div class="empty"><div class="big">🛒</div><h2>Tu carrito está vacío</h2><p style="margin:10px 0 20px">¡Hay mucha ropa esperándote!</p><a class="btn btn-orange" href="#/catalogo">Ir al catálogo</a></div></div>`;
    return;
  }
  const t = totals();
  app.innerHTML = `<div class="wrap page"><h1 class="page-title">Tu carrito (${cartQty()})</h1><div class="cart">
    <div>${state.cart.map((i, idx) => `<div class="cart-item">
      <a class="cart-thumb" href="#/producto/${i.id}" style="${tint(i.hex)}">${productVisual(i, i.hex)}</a>
      <div><b>${esc(i.name)}</b><div class="cart-meta">Talla: <b>${esc(i.size)}</b> · Color: <span class="sw sw-sm" style="background:${i.hex}"></span> ${esc(i.color)}</div>
        <div class="cart-meta">${money(i.price)} c/u</div><button class="rm" data-rm="${idx}">✕ Eliminar</button> <button class="rm" style="color:var(--ink)" data-save="${idx}">♥ Mover a favoritos</button></div>
      <div style="text-align:right"><div class="qty"><button data-q="${idx}" data-d="-1">−</button><span>${i.qty}</span><button data-q="${idx}" data-d="1">+</button></div><div style="font-weight:800;margin-top:8px">${money(i.price * i.qty)}</div></div>
    </div>`).join('')}</div>
    <aside class="summary"><h3>Resumen</h3>
      ${t.falta > 0 ? `<p class="note">¡Te faltan <b>${money(t.falta)}</b> para envío GRATIS!</p>` : '<p class="note" style="color:var(--green);font-weight:700">🎉 ¡Tienes envío gratis!</p>'}
      <div class="progress"><div style="width:${Math.min(100, (t.sub - t.disc) / t.free * 100)}%"></div></div>
      <form class="coupon" id="cpForm">${state.coupon ? `<div class="coupon-on">🎟️ <b>${esc(state.coupon.code)}</b> · ${esc(state.coupon.label)} <button type="button" class="rm" id="cpRm">Quitar</button></div>`
        : `<input class="input" id="cpCode" placeholder="¿Tienes un cupón?" autocomplete="off"><button class="btn btn-sm">Aplicar</button>`}</form>
      <div class="sum-row"><span>Subtotal</span><b>${money(t.sub)}</b></div>
      ${t.disc ? `<div class="sum-row" style="color:var(--green)"><span>Descuento</span><b>-${money(t.disc)}</b></div>` : ''}
      <div class="sum-row"><span>Envío</span><b>${t.ship ? money(t.ship) : 'GRATIS'}</b></div>
      <div class="sum-row sum-total"><span>Total</span><span>${money(t.total)}</span></div>
      <a class="btn btn-orange btn-block" style="margin-top:14px" href="#/checkout">Pagar ahora →</a>
      <a class="btn btn-ghost btn-block" style="margin-top:8px" href="#/catalogo">Seguir comprando</a>
      <p class="note" style="margin-top:12px;text-align:center">🔒 Compra segura · IVA incluido</p>
    </aside></div></div>`;
  $$('[data-rm]').forEach(b => b.onclick = () => { state.cart.splice(b.dataset.rm, 1); saveCart(); viewCart(); });
  $$('[data-save]').forEach(b => b.onclick = () => { const it = state.cart[b.dataset.save]; if (!state.wish.has(it.id)) toggleWish(it.id); state.cart.splice(b.dataset.save, 1); saveCart(); viewCart(); });
  $$('[data-q]').forEach(b => b.onclick = () => {
    const it = state.cart[b.dataset.q], n = it.qty + Number(b.dataset.d);
    if (n < 1) return; if (n > it.stock) return toast(it.stock === 1 ? 'Solo hay 1 disponible' : `Solo hay ${it.stock} disponibles`);
    it.qty = n; saveCart(); viewCart();
  });
  $('#cpForm').onsubmit = async e => {
    e.preventDefault();
    try { state.coupon = await api(`/coupons/check?code=${encodeURIComponent($('#cpCode').value)}&subtotal=${cartSubtotal()}`); toast('🎟️ Cupón aplicado'); viewCart(); }
    catch (er) { toast(er.message); }
  };
  if ($('#cpRm')) $('#cpRm').onclick = () => { state.coupon = null; viewCart(); };
}

const PAY = {
  tarjeta: ['💳', 'Tarjeta', 'Crédito o débito'], paypal: ['🅿️', 'PayPal', 'Paga con tu cuenta'], mercadopago: ['🤝', 'Mercado Pago', 'Tarjeta, saldo o efectivo'],
  transferencia: ['🏦', 'Transferencia', 'SPEI'], oxxo: ['🏪', 'OXXO', 'Efectivo en tienda'], contraentrega: ['📦', 'Contra entrega', 'Paga al recibir'],
};
async function viewCheckout() {
  if (!state.user) { toast('Inicia sesión o crea tu cuenta para pagar'); location.hash = '#/login?next=checkout'; return; }
  if (!state.cart.length) { location.hash = '#/carrito'; return; }
  await loadMeta(); await refreshCoupon();
  const t = totals(), addrs = state.user.addresses || [], mp = state.meta.payments.mercadopago;
  const methods = Object.keys(PAY).filter(k => k !== 'mercadopago' || mp);
  let method = mp ? 'mercadopago' : 'tarjeta';
  const a0 = addrs[0] || { name: state.user.name, phone: state.user.phone || '' };
  app.innerHTML = `<div class="wrap page"><h1 class="page-title">Finalizar compra</h1>
    <div class="steps"><div class="step on"><i>1</i>Carrito</div><div class="step on"><i>2</i>Envío y pago</div><div class="step"><i>3</i>Confirmación</div></div>
    <div class="cart"><div>
      <div class="box"><h3>📍 Dirección de envío</h3>
        ${addrs.length ? `<div class="field"><label>Mis direcciones</label><select class="input" id="addrSel">${addrs.map((a, i) => `<option value="${i}">${esc(a.alias || a.street)} — ${esc(a.city)}</option>`).join('')}<option value="new">+ Usar otra dirección</option></select></div>` : ''}
        <div class="grid2"><div class="field"><label>Nombre completo *</label><input class="input" id="a_name"></div><div class="field"><label>Teléfono *</label><input class="input" id="a_phone" placeholder="10 dígitos"></div></div>
        <div class="field"><label>Calle y número *</label><input class="input" id="a_street" placeholder="Av. Siempre Viva 742, int. 3"></div>
        <div class="grid3"><div class="field"><label>Colonia</label><input class="input" id="a_col"></div><div class="field"><label>Ciudad *</label><input class="input" id="a_city"></div><div class="field"><label>C.P. *</label><input class="input" id="a_zip" maxlength="5"></div></div>
        <div class="grid2"><div class="field"><label>Estado</label><input class="input" id="a_state"></div><div class="field"><label>Referencias</label><input class="input" id="a_ref" placeholder="Casa azul, portón negro"></div></div>
        <label class="chk" id="saveWrap"><input type="checkbox" id="a_save" ${addrs.length ? '' : 'checked'}> Guardar esta dirección en mi cuenta</label>
      </div>
      <div class="box"><h3>💰 Método de pago</h3>
        ${mp ? '' : '<div class="demo-note">⚠️ <b>Modo demostración:</b> los pagos son simulados; no se cobra ni se guardan datos de tarjeta. Para cobrar de verdad activa Mercado Pago (ver PUBLICAR.md).</div>'}
        <div class="pay-methods">${methods.map(k => `<div class="pay-opt ${k === method ? 'on' : ''}" data-m="${k}" tabindex="0"><span class="ico">${PAY[k][0]}</span>${PAY[k][1]}<small>${PAY[k][2]}</small></div>`).join('')}</div>
        <div id="payForm"></div>
      </div>
    </div>
    <aside class="summary"><h3>Tu pedido</h3>
      ${state.cart.map(i => `<div class="sum-row" style="font-size:13px"><span>${i.qty}× ${esc(i.name)} <span class="note">(${esc(i.size)}, ${esc(i.color)})</span></span><b>${money(i.price * i.qty)}</b></div>`).join('')}
      <div class="sum-row" style="border-top:1px solid var(--line);padding-top:10px"><span>Subtotal</span><b>${money(t.sub)}</b></div>
      ${t.disc ? `<div class="sum-row" style="color:var(--green)"><span>Cupón ${esc(state.coupon.code)}</span><b>-${money(t.disc)}</b></div>` : ''}
      <div class="sum-row"><span>Envío</span><b>${t.ship ? money(t.ship) : 'GRATIS'}</b></div>
      <div class="sum-row sum-total"><span>Total</span><span>${money(t.total)}</span></div>
      <div class="err" id="cerr"></div>
      <button class="btn btn-orange btn-block" id="placeOrder">Confirmar pedido</button>
      <p class="note" style="margin-top:10px;text-align:center">Al confirmar aceptas los términos y la política de devoluciones.</p>
    </aside></div></div>`;
  const F = ['name', 'phone', 'street', 'col', 'city', 'zip', 'state', 'ref'];
  const fill = a => F.forEach(k => $('#a_' + k).value = a?.[k] || '');
  fill(a0);
  if ($('#addrSel')) { $('#saveWrap').hidden = true; $('#addrSel').onchange = e => { const v = e.target.value; fill(v === 'new' ? { name: state.user.name, phone: state.user.phone } : addrs[v]); $('#saveWrap').hidden = v !== 'new'; $('#a_save').checked = v === 'new'; }; }
  const renderPay = () => {
    const f = $('#payForm');
    if (method === 'tarjeta') {
      f.innerHTML = `<div class="card-preview"><div class="brand" id="cbrand">TARJETA</div><div class="num" id="cnum">•••• •••• •••• ••••</div><div class="row"><span id="cname2">NOMBRE DEL TITULAR</span><span id="cexp">MM/AA</span></div></div>
        <div class="field"><label>Número de tarjeta</label><input class="input" id="c_num" inputmode="numeric" autocomplete="off" placeholder="0000 0000 0000 0000" maxlength="19"></div>
        <div class="field"><label>Nombre en la tarjeta</label><input class="input" id="c_name" autocomplete="off"></div>
        <div class="grid3"><div class="field"><label>Vencimiento</label><input class="input" id="c_exp" placeholder="MM/AA" maxlength="5" autocomplete="off"></div><div class="field"><label>CVV</label><input class="input" id="c_cvv" maxlength="4" inputmode="numeric" autocomplete="off" type="password"></div>
        <div class="field"><label>Número de cuotas</label><select class="input"><option>1 cuota</option><option>3 cuotas</option><option>6 cuotas</option><option>12 cuotas</option></select></div></div>`;
      $('#c_num').oninput = e => { const v = e.target.value.replace(/\D/g, '').slice(0, 16); e.target.value = v.replace(/(.{4})/g, '$1 ').trim(); $('#cnum').textContent = (v + '•'.repeat(16 - v.length)).replace(/(.{4})/g, '$1 ').trim(); $('#cbrand').textContent = /^4/.test(v) ? 'VISA' : /^5[1-5]/.test(v) ? 'MASTERCARD' : /^3[47]/.test(v) ? 'AMEX' : 'TARJETA'; };
      $('#c_name').oninput = e => $('#cname2').textContent = e.target.value.toUpperCase() || 'NOMBRE DEL TITULAR';
      $('#c_exp').oninput = e => { let v = e.target.value.replace(/\D/g, '').slice(0, 4); if (v.length > 2) v = v.slice(0, 2) + '/' + v.slice(2); e.target.value = v; $('#cexp').textContent = v || 'MM/AA'; };
    } else f.innerHTML = `<div class="ref-box">${{
      paypal: `Al confirmar, serías redirigido a <b>PayPal</b> para autorizar el pago de <b>${money(t.total)}</b> (simulado).`,
      mercadopago: `Al confirmar te llevaremos a <b>Mercado Pago</b> para pagar <b>${money(t.total)}</b> con tarjeta, saldo, OXXO o transferencia. Tu pedido se marca como pagado en cuanto se apruebe.`,
      transferencia: 'Recibirás la <b>CLABE interbancaria</b> y una referencia para pagar por SPEI. Enviamos al confirmar el pago (máx. 48 h).',
      oxxo: 'Te daremos una <b>referencia</b> para pagar en efectivo en cualquier OXXO. Tienes 72 h para pagar.',
      contraentrega: 'Pagas en efectivo o con tarjeta <b>al recibir tu pedido</b>.',
    }[method]}</div>`;
  };
  renderPay();
  $$('.pay-opt').forEach(o => o.onclick = o.onkeydown = e => { if (e.type === 'keydown' && e.key !== 'Enter') return; $$('.pay-opt').forEach(x => x.classList.remove('on')); o.classList.add('on'); method = o.dataset.m; renderPay(); });
  $('#placeOrder').onclick = async () => {
    const a = Object.fromEntries(F.map(k => [k, $('#a_' + k).value.trim()]));
    const err = m => { $('#cerr').textContent = m; };
    if (!a.name || !a.street || !a.city || !a.zip || !a.phone) return err('Completa los campos obligatorios (*) de la dirección');
    if (!/^\d{5}$/.test(a.zip)) return err('El código postal debe tener 5 dígitos');
    if (method === 'tarjeta' && ($('#c_num').value.replace(/\D/g, '').length < 15 || !$('#c_name').value.trim() || !/^\d\d\/\d\d$/.test($('#c_exp').value) || $('#c_cvv').value.length < 3)) return err('Completa los datos de la tarjeta');
    $('#placeOrder').disabled = true; $('#placeOrder').textContent = 'Procesando...';
    try {
      if ($('#a_save').checked && !$('#saveWrap').hidden) {
        const r = await api('/me', { method: 'PUT', body: { addresses: [...addrs, { ...a, alias: 'Dirección ' + (addrs.length + 1) }] } }); state.user = r.user;
      }
      const o = await api('/orders', { method: 'POST', body: { items: state.cart.map(i => ({ id: i.id, size: i.size, color: i.color, qty: i.qty })), address: a, payment_method: method, coupon: state.coupon?.code } });
      state.cart = []; state.coupon = null; saveCart();
      if (o.redirect) { location.href = o.redirect; return; }
      location.hash = '#/exito/' + o.id;
    } catch (e) { err(e.message); $('#placeOrder').disabled = false; $('#placeOrder').textContent = 'Confirmar pedido'; }
  };
}

async function viewSuccess(id) {
  const o = (await api('/orders/mine')).find(x => x.id == id);
  if (!o) { location.hash = '#/cuenta'; return; }
  const ref = 'TJ' + String(o.id).padStart(6, '0') + String(Math.round(o.total)).padStart(5, '0');
  const extra = {
    transferencia: `<div class="ref-box" style="margin:18px auto;max-width:440px;text-align:left">Transfiere <b>${money(o.total)}</b> a:<br>Banco: <b>Banco Demo</b><br>CLABE: <code>000 000 0000000000 0</code><br>Referencia: <code>${ref}</code></div>`,
    oxxo: `<div class="ref-box" style="margin:18px auto;max-width:440px;text-align:left">Paga <b>${money(o.total)}</b> en cualquier OXXO con la referencia:<br><code>${ref.replace(/(.{4})/g, '$1 ')}</code></div>`,
  }[o.payment_method] || '';
  app.innerHTML = `<div class="wrap page"><div class="success"><div class="big">🦡🎉</div><h1>¡Pedido confirmado!</h1>
    <p>Tu pedido <b>#${o.id}</b> por <b>${money(o.total)}</b> fue registrado. Estado: <span class="status st-${o.status}">${o.status}</span></p>
    ${extra}<p class="note" style="margin:10px 0 24px">Te enviamos la confirmación a <b>${esc(state.user.email)}</b> y te avisaremos cuando cambie de estado.</p>
    <a class="btn btn-orange" href="#/cuenta">Ver mis pedidos</a> <a class="btn btn-ghost" href="#/catalogo">Seguir comprando</a></div></div>`;
}

async function viewFavorites() {
  const ids = [...state.wish];
  const list = ids.length ? await api('/products?ids=' + ids.join(',')) : [];
  app.innerHTML = `<div class="wrap page"><h1 class="page-title">Mis favoritos ❤️</h1>
    ${!state.user && ids.length ? '<p class="note" style="margin-bottom:14px"><a class="link" href="#/login">Inicia sesión</a> para guardar tus favoritos en tu cuenta y verlos en cualquier dispositivo.</p>' : ''}
    ${list.length ? `<div class="products">${list.map(productCard).join('')}</div>` : '<div class="empty"><div class="big">♡</div><h2>Aún no tienes favoritos</h2><p>Toca el corazón de cualquier producto para guardarlo aquí.</p><a class="btn btn-orange" style="margin-top:14px" href="#/catalogo">Explorar catálogo</a></div>'}</div>`;
}

async function viewHelp() {
  await loadMeta();
  app.innerHTML = `<div class="wrap page" style="max-width:860px"><h1 class="page-title">Ayuda</h1>
    <div class="box"><h3>🚚 Envíos</h3><p>Enviamos a toda Colombia desde Sogamoso, Boyacá, en 3–5 días hábiles. Costo: ${money(state.meta.shippingCost)}. <b>Gratis</b> desde ${money(state.meta.shippingFreeFrom)}. Cuando tu pedido salga te mandamos el número de guía por correo.</p></div>
    <div class="box"><h3>🔄 Cambios y devoluciones</h3><p>30 días naturales desde que recibes tu pedido. Prendas sin uso y con etiquetas. Puedes cancelar un pedido desde “Mis pedidos” mientras no haya sido enviado.</p></div>
    <div class="box"><h3>💳 Métodos de pago</h3><ul style="padding-left:18px"><li>Tarjeta de crédito/débito (a cuotas)</li><li>Mercado Pago</li><li>PayPal</li><li>Transferencia SPEI</li><li>Efectivo en OXXO</li><li>Pago contra entrega</li></ul></div>
    <div class="box"><h3>🎟️ Cupones</h3><p>Escribe tu código en el carrito y presiona “Aplicar”. Solo se puede usar un cupón por pedido.</p></div>
    <div class="box"><h3>💬 ¿Más dudas?</h3><p>${waLink() ? `<a class="btn btn-sm" style="background:#25d366;border-color:#25d366" href="${waLink()}" target="_blank" rel="noopener">Escríbenos por WhatsApp</a>` : 'Escríbenos a ' + esc(S().store_email)}</p></div>
    <div class="box"><h3>📏 Tallas</h3><p>Consulta la <a class="link" href="#/guia-tallas">guía de tallas</a>.</p></div></div>`;
}
