/* ===== Router & boot ===== */
const computed = new Set();
function go(tab) {
  if (!document.getElementById('tab-' + tab)) tab = 'home';
  $$('section.tab').forEach(s => s.classList.toggle('active', s.id === 'tab-' + tab));
  $$('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  if (location.hash !== '#' + tab) history.replaceState(null, '', '#' + tab);
  if (!computed.has(tab) || tab === 'home') { computed.add(tab); Modules[tab].compute(); }
  else Object.keys(charts).forEach(k => charts[k].resize && charts[k].resize());
  window.scrollTo({ top: 0 });
}
document.addEventListener('DOMContentLoaded', () => {
  const theme = Store.get('ailab_theme', 'dark');
  document.documentElement.dataset.theme = theme;
  Object.values(Modules).forEach(m => { try { m.init(); } catch (e) { console.error(m.title, e); } });
  $('#tabs').onclick = e => { const t = e.target.closest('button'); if (t) go(t.dataset.tab); };
  document.body.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) go(g.dataset.go); });
  $('#themeBtn').onclick = () => {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t; Store.set('ailab_theme', t);
    const cur = (location.hash || '#home').slice(1); computed.clear(); go(cur);
  };
  window.addEventListener('hashchange', () => go(location.hash.slice(1)));
  go((location.hash || '#home').slice(1));
});
