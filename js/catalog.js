// Catalog page — search, tag filters, spec cards
document.addEventListener('DOMContentLoaded', function () {
  const CATS = { transport: 'transportGrid', property: 'propertyGrid', items: 'itemsGrid' };
  let activeCat = 'transport';
  let activeTag = 'all';
  let query = '';

  const searchEl = document.getElementById('catalogSearch');
  const chipsEl = document.getElementById('filterChips');

  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function tagsOf(cat) {
    const set = new Set();
    (CATALOG[cat] || []).forEach(it => (it.tags || []).forEach(t => set.add(t)));
    return ['all', ...Array.from(set)];
  }

  function renderChips() {
    chipsEl.innerHTML = tagsOf(activeCat).map(tag =>
      '<button class="chip' + (tag === activeTag ? ' active' : '') + '" data-tag="' + esc(tag) + '">' +
      (tag === 'all' ? 'Все' : esc(tag)) + '</button>'
    ).join('');
  }

  function render() {
    const grid = document.getElementById(CATS[activeCat]);
    if (!grid) return;
    Object.values(CATS).forEach(id => {
      const el = document.getElementById(id);
      if (el && el !== grid) el.innerHTML = '';
    });

    const q = query.toLowerCase().trim();
    const list = (CATALOG[activeCat] || []).filter(it => {
      const tagOk = activeTag === 'all' || (it.tags || []).includes(activeTag);
      const qOk = !q || it.name.toLowerCase().includes(q) || it.desc.toLowerCase().includes(q) ||
        (it.tags || []).join(' ').toLowerCase().includes(q);
      return tagOk && qOk;
    });

    if (!list.length) {
      grid.innerHTML = '<div class="catalog-empty">Ничего не найдено. Измените запрос или фильтр.</div>';
      return;
    }

    grid.innerHTML = list.map((it, i) => {
      const specs = [];
      if (it.speed) specs.push('<span class="spec"><b>⚡</b>' + esc(it.speed) + '</span>');
      if (it.seats) specs.push('<span class="spec"><b>👥</b>' + it.seats + ' мест</span>');
      return '<div class="cat-card" style="animation-delay:' + (i * 40) + 'ms" data-idx="' + i + '">' +
        '<div class="cat-icon">' + it.icon + '</div>' +
        '<div class="cat-name">' + esc(it.name) + '</div>' +
        '<div class="cat-desc">' + esc(it.desc) + '</div>' +
        (specs.length ? '<div class="cat-specs">' + specs.join('') + '</div>' : '') +
        (it.price ? '<div class="cat-price">' + esc(it.price) + ' ₽</div>' : '') +
        '<div class="cat-tags">' + (it.tags || []).map(t => '<span class="tag">' + esc(t) + '</span>').join('') + '</div>' +
        '</div>';
    }).join('');

    grid.querySelectorAll('.cat-card').forEach(card => {
      card.addEventListener('click', () => {
        const it = list[+card.dataset.idx];
        openDetail(it);
      });
    });
  }

  function openDetail(it) {
    const rows = [];
    if (it.speed) rows.push('<p><b>Скорость:</b> ' + esc(it.speed) + '</p>');
    if (it.seats) rows.push('<p><b>Мест:</b> ' + it.seats + '</p>');
    if (it.price) rows.push('<p><b>Цена:</b> ' + esc(it.price) + ' ₽</p>');
    document.getElementById('modalTitle').textContent = it.name;
    document.getElementById('modalBody').innerHTML =
      '<p>' + esc(it.desc) + '</p>' +
      (rows.length ? '<h3>Характеристики</h3>' + rows.join('') : '') +
      '<h3>Категории</h3><p>' + (it.tags || []).join(', ') + '</p>';
    document.getElementById('modalOverlay').classList.add('active');
  }

  // Tabs
  document.querySelectorAll('#catalogTabs .tab-btn').forEach(btn => {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#catalogTabs .tab-btn').forEach(b => b.classList.remove('active'));
      this.classList.add('active');
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      document.getElementById('tab-' + this.dataset.tab).classList.add('active');
      activeCat = this.dataset.tab;
      activeTag = 'all';
      renderChips();
      render();
    });
  });

  // Filter chips (delegated)
  chipsEl.addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    activeTag = chip.dataset.tag;
    renderChips();
    render();
  });

  // Search
  let t;
  searchEl.addEventListener('input', function () {
    clearTimeout(t);
    t = setTimeout(() => { query = this.value; render(); }, 200);
  });

  // Modal
  const overlay = document.getElementById('modalOverlay');
  const closeBtn = document.getElementById('modalClose');
  if (closeBtn) closeBtn.addEventListener('click', () => overlay.classList.remove('active'));
  if (overlay) overlay.addEventListener('click', e => { if (e.target === overlay) overlay.classList.remove('active'); });

  renderChips();
  render();
});