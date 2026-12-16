const $ = (selector) => document.querySelector(selector);
const panel = $('#day-panel');
const tabHost = $('.day-tabs');
let activeDay = 0;
let trip = null;
let budgetData = null;
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const readState = (key) => { try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch { return {}; } };
const saveState = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { setCacheStatus('無法儲存本機備註或勾選'); } };

function setCacheStatus(message) {
  const status = $('#offline-status');
  if (status) status.textContent = message;
}
function updateConnectionStatus() {
  if (!navigator.onLine) setCacheStatus('離線快取版本｜使用已儲存資料');
  else if (navigator.serviceWorker?.controller) setCacheStatus('線上瀏覽｜離線快取已備妥');
  else setCacheStatus('線上瀏覽｜正在準備離線資料');
}
window.addEventListener('online', updateConnectionStatus);
window.addEventListener('offline', updateConnectionStatus);

function renderTabs() {
  tabHost.innerHTML = trip.days.map((day, index) => `<button class="day-tab" role="tab" id="tab-${index}" aria-controls="day-panel" aria-selected="${index === activeDay}" tabindex="${index === activeDay ? 0 : -1}" data-day="${index}"><b>DAY ${index + 1}</b><span>${esc(day.date)}</span></button>`).join('');
  tabHost.querySelectorAll('.day-tab').forEach((button) => {
    button.addEventListener('click', () => { activeDay = Number(button.dataset.day); renderTabs(); renderDay(); });
    button.addEventListener('keydown', (event) => {
      if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      activeDay = (activeDay + (event.key === 'ArrowRight' ? 1 : trip.days.length - 1)) % trip.days.length;
      renderTabs(); renderDay(); $(`#tab-${activeDay}`).focus();
    });
  });
}
function renderDay() {
  const day = trip.days[activeDay];
  const completed = readState('hk-done');
  const notes = readState('hk-notes');
  panel.setAttribute('aria-labelledby', `tab-${activeDay}`);
  panel.innerHTML = `<div class="day-title"><div><h3>${esc(day.title)}</h3><p>${esc(day.date)}　·　每日以${esc(trip.hotel.name)}為出發與返回據點</p></div><span class="day-pill">${esc(day.tag)}</span></div><div class="day-columns"><div class="timeline">${day.events.map((item, eventIndex) => {
    const key = item.id || `${activeDay}-${eventIndex}`;
    const isDone = completed[key] ?? completed[`${activeDay}-${eventIndex}`];
    const map = item.map ? `<a class="food-link" href="${esc(item.map)}" target="_blank" rel="noreferrer">Google Maps ↗</a>` : '';
    return `<article class="event ${isDone ? 'done' : ''}"><time>${esc(item.time)}</time><span class="dot"></span><div><h4><label><input class="check" type="checkbox" data-check="${esc(key)}" ${isDone ? 'checked' : ''}>${esc(item.title)}</label></h4><p>${esc(item.detail)}</p>${map}</div></article>`;
  }).join('')}</div><aside><div class="side-card"><h4>今日吃什麼</h4>${day.food.map((food) => `<p><b>${esc(food.name)}</b><br>${esc(food.detail)}<br><a class="food-link" href="${esc(food.map)}" target="_blank" rel="noreferrer">Google Maps ↗</a></p>`).join('')}</div><div class="side-card"><h4>移動方式</h4>${day.route.map((route) => `<div class="transport-row"><b>${esc(route.type)}</b><span>${esc(route.detail)}</span></div>`).join('')}<a class="map-link" href="${esc(day.map)}" target="_blank" rel="noreferrer">開啟今日導航 ↗</a><p class="muted">交通時間為估算；候車、步行與排隊另計。離線時地圖連結需恢復網路才能使用。</p></div><div class="side-card"><h4>每日預算</h4><p>${esc(day.budget)} / 人</p><p class="muted">餐飲、交通及活動粗估；實際依票券與消費調整。</p></div><div class="side-card"><h4>資訊來源</h4><p><a class="food-link" href="${esc(day.source)}" target="_blank" rel="noreferrer">官方／景點資訊 ↗</a></p></div></aside></div><div class="note-box"><label for="day-note">我的備註</label><textarea id="day-note" placeholder="加上集合資訊、取件提醒或想去的小店…">${esc(notes[activeDay] || '')}</textarea><div class="save-hint" id="save-hint">備註與完成狀態保存在此裝置；更新網站不會清除</div></div>`;
  panel.querySelectorAll('[data-check]').forEach((checkbox) => checkbox.addEventListener('change', () => {
    const state = readState('hk-done'); state[checkbox.dataset.check] = checkbox.checked; saveState('hk-done', state);
    checkbox.closest('.event').classList.toggle('done', checkbox.checked);
  }));
  panel.querySelector('#day-note').addEventListener('input', (event) => {
    const state = readState('hk-notes'); state[activeDay] = event.target.value; saveState('hk-notes', state);
    $('#save-hint').textContent = '已儲存在此裝置';
  });
}
function formatTwd(value) { return Math.round(value).toLocaleString('zh-TW'); }
function renderBudget() {
  const categories = budgetData.categories_per_person_twd;
  const totals = budgetData.totals_per_person_twd;
  const group = budgetData.group_totals_twd;
  $('#budget-overview').textContent = `NT$${formatTwd(totals.all_in_low)}–${formatTwd(totals.all_in_high)}`;
  $('#budget-card').innerHTML = `<div class="budget-list">${categories.map((item) => `<div class="budget-line"><span>${esc(item.category)} <small>· ${esc(item.status)}</small></span><b>NT$${formatTwd(item.low)}${item.low === item.high ? '' : `–${formatTwd(item.high)}`}</b></div>`).join('')}</div><div class="budget-total"><small>每人全包估算</small><strong>NT$${formatTwd(totals.all_in_low)}–${formatTwd(totals.all_in_high)}</strong><p>全團約 NT$${formatTwd(group.all_in_low)}–${formatTwd(group.all_in_high)}<br>目標 NT$${budgetData.per_person_target_twd.min.toLocaleString()}–${budgetData.per_person_target_twd.max.toLocaleString()} 為不含機票住宿。</p><span class="budget-alert">不含機票住宿 NT$${formatTwd(totals.excluding_airfare_and_hotel_low)}–${formatTwd(totals.excluding_airfare_and_hotel_high)}／人</span></div>`;
}
function renderAirportTransfers() {
  $('#transfer-cards').innerHTML = trip.airportTransfers.map((transfer) => `<article class="transfer-card"><div class="transfer-card-heading"><span class="transfer-direction">${esc(transfer.direction)}</span><span>${esc(transfer.date)}</span></div><h3>${esc(transfer.route)}</h3><dl><div><dt>會合與出發</dt><dd>${esc(transfer.meeting)}</dd></div><div><dt>等候安排</dt><dd>${esc(transfer.wait)}</dd></div><div><dt>車輛與行李</dt><dd>${esc(transfer.vehicle)}</dd></div></dl></article>`).join('');
}
async function start() {
  updateConnectionStatus();
  try {
    const [tripResponse, budgetResponse] = await Promise.all([fetch('./data/itinerary.json'), fetch('./data/budget.json')]);
    if (!tripResponse.ok || !budgetResponse.ok) throw new Error('旅遊資料讀取失敗');
    [trip, budgetData] = await Promise.all([tripResponse.json(), budgetResponse.json()]);
    document.title = `${trip.tripTitle}｜香港四日行程`;
    $('#trip-title').textContent = trip.tripTitle;
    $('#brand-title').innerHTML = `${esc(trip.tripTitle)}<small>JAN 07—10 · 2027</small>`;
    $('#trip-subtitle').textContent = trip.subtitle;
    $('#hotel-map-link').href = trip.hotel.map;
    $('#hotel-address').textContent = trip.hotel.address;
    $('#hotel-details').textContent = `入住 ${trip.hotel.checkIn}｜退房 ${trip.hotel.checkOut}｜大堂位於${trip.hotel.lobbyFloor}樓`;
    $('#hotel-transport').textContent = trip.hotel.access + trip.hotel.transport;
    $('#hotel-phone').href = `tel:${trip.hotel.phone.replace(/\s/g, '')}`;
    $('#hotel-phone').textContent = `電話：${trip.hotel.phone}`;
    $('#hotel-map-details').href = trip.hotel.map;
    $('#flight-outbound').textContent = `${trip.flights[0].number} · ${trip.flights[0].departure} → ${trip.flights[0].arrival}`;
    $('#flight-return').textContent = `${trip.flights[1].number} · ${trip.flights[1].departure} → ${trip.flights[1].arrival}`;
    renderTabs(); renderDay(); renderBudget(); renderAirportTransfers();
    panel.setAttribute('aria-busy', 'false');
    document.documentElement.dataset.appReady = 'true';
  } catch (error) {
    panel.setAttribute('aria-busy', 'false');
    panel.innerHTML = `<p role="alert">目前無法載入行程資料。請連線後重新整理；若曾成功開啟網站，請確認已由 HTTPS 網址進入。</p>`;
    setCacheStatus('旅遊資料尚未快取');
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    try { await navigator.serviceWorker.register('./service-worker.js'); }
    catch { setCacheStatus(navigator.onLine ? '線上瀏覽｜離線快取尚未啟用' : '離線快取尚未啟用'); }
    navigator.serviceWorker.addEventListener('controllerchange', updateConnectionStatus);
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'CACHE_READY') updateConnectionStatus();
      if (event.data?.type === 'CACHE_UPDATED') setCacheStatus(navigator.onLine ? '線上瀏覽｜離線資料已更新' : '離線快取版本｜使用已儲存資料');
    });
    updateConnectionStatus();
  }
}
start();
