// Laws page
document.addEventListener('DOMContentLoaded', function() {
  function renderLaws(containerId, laws) {
    const container = document.getElementById(containerId);
    if (!container || !laws) return;
    container.innerHTML = laws.map(l => `
      <div class="law-item" onclick='openLaw("${l.num}", "${l.title.replace(/"/g, '\\"')}", "${l.content.replace(/"/g, '\\"')}")'>
        <span class="law-num">${l.num}</span>
        <span class="law-title">${l.title}</span>
        <span class="law-arrow">&#8594;</span>
      </div>
    `).join('');
  }

  window.openLaw = function(num, title, content) {
    const body = `
      <h3>${num} — ${title}</h3>
      <p>${content}</p>
      <h3>Полный текст</h3>
      <p><a href="https://forum.rmrp.ru" target="_blank">Полный текст на форуме RMRP</a></p>
    `;
    openModal(num + ' ' + title, body);
  };

  if (typeof LAWS !== 'undefined') {
    renderLaws('constitutionList', LAWS.constitution);
    renderLaws('ukList', LAWS.uk);
    renderLaws('kapList', LAWS.kap);
    renderLaws('fzList', LAWS.fz);
  }
});