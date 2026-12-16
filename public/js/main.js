/* EL TEJÓN 2 — enrutador e inicio */
async function router() {
  const [path] = location.hash.slice(1).split('?');
  const parts = (path || '/').split('/').filter(Boolean);
  $('#nav').classList.remove('open');
  $$('#nav a').forEach(a => a.classList.toggle('active', a.getAttribute('href') === location.hash || (a.getAttribute('href') === '#/' && !parts.length)));
  document.body.classList.toggle('in-admin', parts[0] === 'admin');
  window.scrollTo(0, 0);
  try {
    switch (parts[0]) {
      case undefined: return await viewHome();
      case 'catalogo': return await viewCatalog();
      case 'producto': return await viewProduct(parts[1]);
      case 'carrito': return await viewCart();
      case 'checkout': return await viewCheckout();
      case 'exito': return await viewSuccess(parts[1]);
      case 'favoritos': return await viewFavorites();
      case 'login': return viewLogin();
      case 'reset': return viewReset(parts[1]);
      case 'cuenta': return await viewAccount(parts[1]);
      case 'ayuda': return await viewHelp();
      case 'guia-tallas': await viewHome(); return sizeGuide();
      case 'admin': return await viewAdmin(parts[1], parts[2]);
      default: app.innerHTML = `<div class="wrap page empty"><div class="big">🦡</div><h2>Página no encontrada</h2><a class="btn" href="#/" style="margin-top:14px">Ir al inicio</a></div>`;
    }
  } catch (e) {
    app.innerHTML = `<div class="wrap page empty"><div class="big">⚠️</div><h2>Algo salió mal</h2><p>${esc(e.message)}</p><a class="btn" href="#/" style="margin-top:14px">Volver al inicio</a></div>`;
  }
}

$('#searchForm').onsubmit = e => { e.preventDefault(); const q = $('#searchInput').value.trim(); location.hash = '#/catalogo' + (q ? '?q=' + encodeURIComponent(q) : ''); };
$('#menuBtn').onclick = () => $('#nav').classList.toggle('open');
window.addEventListener('hashchange', router);

(async function init() {
  if (DEMO) demoBar();
  if (state.token) {
    try { state.user = (await api('/auth/me')).user; await syncWish(); } catch { state.token = null; store.set('tj2_token', null); }
  }
  loadMeta().catch(() => {});
  updateHeader(); router();
})();
