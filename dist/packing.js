const byId = (id) => document.getElementById(id);
const storageKey = 'hk-packing-checked-v1';
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const readChecked = () => { try { return JSON.parse(localStorage.getItem(storageKey) || '{}'); } catch { return {}; } };
let packingData;

function renderProgress() {
  const items = packingData.categories.flatMap((category) => category.items);
  const checked = readChecked();
  const count = items.filter((item) => checked[item.id]).length;
  const percent = items.length ? Math.round(count / items.length * 100) : 0;
  byId('packing-progress-label').textContent = `已完成 ${count} / ${items.length} 項（${percent}%）`;
  byId('packing-progress-bar').style.width = `${percent}%`;
}

function renderChecklist() {
  byId('par-detail').textContent = packingData.visa.detail;
  byId('par-apply').href = packingData.visa.applyUrl;
  byId('par-apply').textContent = packingData.visa.applyLabel;
  byId('par-info').href = packingData.visa.infoUrl;
  byId('par-info').textContent = packingData.visa.infoLabel;
  const checked = readChecked();
  byId('packing-categories').innerHTML = packingData.categories.map((category) => `<section class="packing-category"><div class="packing-category-heading"><h2>${escapeHtml(category.name)}</h2><span>${category.items.filter((item) => checked[item.id]).length}/${category.items.length}</span></div><ul>${category.items.map((item) => `<li><label class="packing-item" for="pack-${escapeHtml(item.id)}"><input type="checkbox" id="pack-${escapeHtml(item.id)}" data-packing-id="${escapeHtml(item.id)}" ${checked[item.id] ? 'checked' : ''}><span>${escapeHtml(item.label)}</span></label></li>`).join('')}</ul></section>`).join('');
  byId('packing-categories').querySelectorAll('[data-packing-id]').forEach((checkbox) => checkbox.addEventListener('change', () => {
    const current = readChecked();
    current[checkbox.dataset.packingId] = checkbox.checked;
    try {
      localStorage.setItem(storageKey, JSON.stringify(current));
      byId('packing-storage-note').textContent = '勾選狀態已儲存在此裝置；網站更新不會清除。';
    } catch {
      byId('packing-storage-note').textContent = '瀏覽器目前無法儲存勾選狀態。';
    }
    checkbox.closest('li').classList.toggle('is-packed', checkbox.checked);
    renderProgress();
    packingData.categories.forEach((category) => {
      const section = checkbox.closest('.packing-category');
      if (section.querySelector('h2')?.textContent === category.name) {
        section.querySelector('.packing-category-heading span').textContent = `${category.items.filter((item) => current[item.id]).length}/${category.items.length}`;
      }
    });
  }));
  byId('packing-categories').querySelectorAll('[data-packing-id]').forEach((checkbox) => checkbox.closest('li').classList.toggle('is-packed', checkbox.checked));
  renderProgress();
}

function updateCacheStatus() {
  const status = byId('packing-cache-status');
  if (!status) return;
  status.textContent = navigator.onLine ? '線上瀏覽｜離線快取可用' : '離線快取版本｜清單與行程資料可查看';
}

async function startPackingPage() {
  try {
    const response = await fetch('./data/packing.json');
    if (!response.ok) throw new Error('Packing data unavailable');
    packingData = await response.json();
    renderChecklist();
  } catch {
    byId('packing-categories').innerHTML = '<p role="alert">無法載入清單。請先連線開啟一次，再使用離線清單。</p>';
  }
  updateCacheStatus();
  window.addEventListener('online', updateCacheStatus);
  window.addEventListener('offline', updateCacheStatus);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./service-worker.js').then(updateCacheStatus).catch(() => {});
  }
}

startPackingPage();
