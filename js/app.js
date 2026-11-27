// Common app logic
document.addEventListener('DOMContentLoaded', function() {
  // Tab switching
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', function() {
      const tab = this.dataset.tab;
      const container = this.closest('.main') || this.closest('.section');
      container.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      container.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      this.classList.add('active');
      const target = container.querySelector('#tab-' + tab);
      if (target) target.classList.add('active');
    });
  });

  // Modal
  const overlay = document.getElementById('modalOverlay');
  const closeBtn = document.getElementById('modalClose');
  if (overlay && closeBtn) {
    closeBtn.addEventListener('click', () => overlay.classList.remove('active'));
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.classList.remove('active');
    });
  }

  function openModal(title, body) {
    const m = document.getElementById('modalOverlay');
    const t = document.getElementById('modalTitle');
    const b = document.getElementById('modalBody');
    if (m && t && b) {
      t.textContent = title;
      b.innerHTML = body;
      m.classList.add('active');
    }
  }
  window.openModal = openModal;

  // Search
  const searchInput = document.getElementById('searchInput');
  if (searchInput) {
    searchInput.addEventListener('input', function() {
      const q = this.value.toLowerCase().trim();
      if (q.length < 2) return;
      let results = [];
      if (typeof FACTIONS !== 'undefined') {
        ['gov','crim','family'].forEach(cat => {
          (FACTIONS[cat]||[]).forEach(f => {
            if (f.name.toLowerCase().includes(q) || f.desc.toLowerCase().includes(q)) {
              results.push({ name: f.name, desc: f.desc, cat: cat });
            }
          });
        });
      }
      if (typeof LAWS !== 'undefined') {
        Object.keys(LAWS).forEach(cat => {
          (LAWS[cat]||[]).forEach(l => {
            if (l.title.toLowerCase().includes(q) || l.num.toLowerCase().includes(q)) {
              results.push({ name: l.num + ' ' + l.title, desc: 'Законодательство', cat: 'laws' });
            }
          });
        });
      }
      if (typeof JOBS !== 'undefined') {
        JOBS.forEach(j => {
          if (j.name.toLowerCase().includes(q) || j.desc.toLowerCase().includes(q)) {
            results.push({ name: j.name, desc: j.salary + '/смена', cat: 'jobs' });
          }
        });
      }
      if (results.length > 0) {
        window.location.href = 'factions.html?q=' + encodeURIComponent(q);
      }
    });
  }
});