// Factions page
document.addEventListener('DOMContentLoaded', function() {
  const urlParams = new URLSearchParams(window.location.search);
  const tabParam = urlParams.get('tab');
  if (tabParam) {
    const tabBtn = document.querySelector(`[data-tab="${tabParam}"]`);
    if (tabBtn) tabBtn.click();
  }

  const searchQ = urlParams.get('q');
  if (searchQ) {
    const input = document.getElementById('searchInput');
    if (input) input.value = searchQ;
  }

  // Render factions
  function renderFactions(containerId, factions) {
    const container = document.getElementById(containerId);
    if (!container || !factions) return;
    container.innerHTML = factions.map(f => `
      <div class="faction-card" onclick='openFaction("${f.name}", "${f.desc.replace(/"/g, '\\"')}", "${f.tags.join(', ')}", "${f.req.replace(/"/g, '\\"')}", "${f.details.replace(/"/g, '\\"')}")'>
        <div class="faction-header">
          <div class="faction-logo ${f.iconClass || 'gov'}">${f.icon}</div>
          <div>
            <div class="faction-name">${f.name}</div>
            <div class="faction-type">${f.type || 'Организация'}</div>
          </div>
        </div>
        <div class="faction-desc">${f.desc}</div>
        <div class="faction-tags">${f.tags.map(t => `<span class="tag">${t}</span>`).join('')}</div>
      </div>
    `).join('');
  }

  window.openFaction = function(name, desc, tags, req, details) {
    const body = `
      <h3>Описание</h3>
      <p>${details}</p>
      <h3>Требования</h3>
      <p>${req}</p>
      <h3>Теги</h3>
      <p>${tags}</p>
      <h3>Форум</h3>
      <p><a href="https://forum.rmrp.ru" target="_blank">${name} — форум RMRP</a></p>
    `;
    openModal(name, body);
  };

  if (typeof FACTIONS !== 'undefined') {
    renderFactions('govFactions', FACTIONS.gov.map(f => ({...f, iconClass: 'gov', type: 'Государственная'})));
    renderFactions('crimFactions', FACTIONS.crim.map(f => ({...f, iconClass: 'crim', type: 'Криминальная'})));
    renderFactions('familyFactions', FACTIONS.family.map(f => ({...f, iconClass: 'family', type: 'Семья'})));
  }
});