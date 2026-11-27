// Jobs page
document.addEventListener('DOMContentLoaded', function() {
  const grid = document.getElementById('jobsGrid');
  if (!grid || typeof JOBS === 'undefined') return;

  grid.innerHTML = JOBS.map(j => `
    <div class="faction-card" onclick="openModal('${j.name}', '<h3>${j.name}</h3><p>${j.desc}</p><h3>Зарплата</h3><p>${j.salary}</p><h3>Требования</h3><p>${j.req}</p><h3>Подробности</h3><p>${j.details}</p>')">
      <div class="faction-header">
        <div class="faction-logo gov">${j.icon}</div>
        <div>
          <div class="faction-name">${j.name}</div>
          <div class="faction-type">${j.salary}</div>
        </div>
      </div>
      <div class="faction-desc">${j.desc}</div>
      <div class="faction-tags">
        <span class="tag">${j.req}</span>
      </div>
    </div>
  `).join('');
});