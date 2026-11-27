// Catalog page
document.addEventListener('DOMContentLoaded', function() {
  function renderItems(containerId, items) {
    const container = document.getElementById(containerId);
    if (!container || !items) return;
    container.innerHTML = items.map(item => `
      <div class="faction-card" onclick="openModal('${item.name}', '<h3>${item.name}</h3><p>${item.desc}</p><h3>Цена</h3><p>${item.price}</p><h3>Категория</h3><p>${item.tags.join(', ')}</p>')">
        <div class="faction-header">
          <div class="faction-logo map">${item.icon}</div>
          <div>
            <div class="faction-name">${item.name}</div>
            <div class="faction-type">${item.price}</div>
          </div>
        </div>
        <div class="faction-desc">${item.desc}</div>
        <div class="faction-tags">${item.tags.map(t => '<span class="tag">' + t + '</span>').join('')}</div>
      </div>
    `).join('');
  }

  if (typeof CATALOG !== 'undefined') {
    renderItems('transportGrid', CATALOG.transport);
    renderItems('propertyGrid', CATALOG.property);
    renderItems('itemsGrid', CATALOG.items);
  }
});