import { fetchForecast, fetchHourly, weatherIcon, weatherText } from './weather.js';
import { rateDay, rateHour, ratingColor } from './rating.js';

const DEFAULT_LAT = 42.9755;
const DEFAULT_LON = 47.4647;

const state = {
  location: { latitude: DEFAULT_LAT, longitude: DEFAULT_LON },
  locationName: 'Альбурикент',
  ratedDays: [],
  bestDates: [],
  hourly: [],
  isLoading: false,
  errorMessage: null,
  month: new Date(),
  selectedDay: null,
  showSettings: false,
  currentTab: 'forecast',
  map: null,
  marker: null,
  searchQuery: '',
  searchResults: [],
  searching: false,
  mapInitialized: false,
  precip: {
    enabled: false,
    loading: false,
    frames: [],
    times: [],
    index: 0,
    timer: null,
    layer: null,
    bounds: null
  }
};

// --- storage ---
function loadLocation() {
  const lat = localStorage.getItem('location.latitude');
  const lon = localStorage.getItem('location.longitude');
  const name = localStorage.getItem('location.name');
  if (lat !== null && lon !== null) {
    state.location = { latitude: Number(lat), longitude: Number(lon) };
  }
  if (name) state.locationName = name;
}
function saveLocation(lat, lon, name) {
  localStorage.setItem('location.latitude', String(lat));
  localStorage.setItem('location.longitude', String(lon));
  if (name) localStorage.setItem('location.name', name);
  state.location = { latitude: lat, longitude: lon };
  if (name) state.locationName = name;
}

// --- helpers ---
function startOfDay(d) { const x = new Date(d); x.setHours(0,0,0,0); return x; }
function isFar(date) {
  const diff = (startOfDay(date) - startOfDay(new Date())) / 86400000;
  return diff > 7;
}
function ratingClass(r) { return ratingColor(r); }
function fmtDate(d) { return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }); }
function fmtDateFull(d) { return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }); }

// --- data ---
async function loadForecast() {
  state.isLoading = true;
  state.errorMessage = null;
  if (state.currentTab === 'forecast') renderView();
  try {
    const [days, hourly] = await Promise.all([
      fetchForecast(state.location.latitude, state.location.longitude, 16),
      fetchHourly(state.location.latitude, state.location.longitude, 16)
    ]);
    const rated = [];
    for (let i = 0; i < days.length; i++) {
      const previous = days.slice(0, i);
      const { rating, reasons } = rateDay(days[i], previous);
      rated.push({ weather: days[i], rating, reasons, isFarForecast: isFar(days[i].date) });
    }
    state.ratedDays = rated;
    state.bestDates = [...rated].sort((a,b) => b.rating - a.rating).slice(0,3);
    state.hourly = hourly;
  } catch (e) {
    state.errorMessage = 'Не удалось загрузить прогноз. Проверьте подключение к интернету.';
  }
  state.isLoading = false;
  if (state.currentTab === 'forecast') renderView();
}

// --- render ---
const app = document.getElementById('app');

function render() {
  app.innerHTML = '';
  const container = document.createElement('div');
  container.className = 'app';

  // topbar
  const topbar = document.createElement('div');
  topbar.className = 'topbar';
  const title = document.createElement('h1');
  title.textContent = 'RideDay';
  topbar.appendChild(title);
  const ornaments = document.createElement('span');
  ornaments.className = 'holiday-ornaments';
  ornaments.setAttribute('aria-hidden', 'true');
  topbar.appendChild(ornaments);
  container.appendChild(topbar);

  const header = document.createElement('div');
  header.className = 'header';
  header.innerHTML = `<h1>Когда лучше поехать кататься?</h1><p>Лучшие даты для конной прогулки по прогнозу погоды</p>`;
  container.appendChild(header);

  // tabs
  const tabs = document.createElement('div');
  tabs.className = 'tabs';
  for (const t of [{id:'forecast', label:'Прогноз'}, {id:'map', label:'Карта'}]) {
    const btn = document.createElement('button');
    btn.className = 'tab' + (state.currentTab === t.id ? ' active' : '');
    btn.dataset.tab = t.id;
    btn.textContent = t.label;
    btn.addEventListener('click', () => {
      if (state.currentTab === t.id) return;
      if (state.currentTab === 'map') cleanupMap();
      state.currentTab = t.id;
      // update active classes without full rebuild
      tabs.querySelectorAll('.tab').forEach(b => {
        b.classList.toggle('active', b.dataset.tab === state.currentTab);
      });
      renderView();
      if (t.id === 'map') setTimeout(initMap, 50);
    });
    tabs.appendChild(btn);
  }
  container.appendChild(tabs);

  const viewContainer = document.createElement('div');
  viewContainer.id = 'view-container';
  viewContainer.className = 'view';
  container.appendChild(viewContainer);

  app.appendChild(container);

  renderView();

  if (state.currentTab === 'map') {
    setTimeout(initMap, 50);
  }
}

function renderView() {
  const vc = document.getElementById('view-container');
  if (!vc) return;
  vc.innerHTML = '';
  vc.className = 'view';
  if (state.currentTab === 'forecast') {
    vc.appendChild(renderForecastView());
  } else {
    vc.appendChild(renderMapView());
  }
  if (state.currentTab === 'map') setTimeout(initMap, 50);
}

function renderForecastView() {
  const wrap = document.createElement('div');
  if (state.isLoading) {
    const loading = document.createElement('div');
    loading.className = 'loading';
    loading.innerHTML = `<div class="spinner"></div>Загрузка прогноза…`;
    wrap.appendChild(loading);
    return wrap;
  }
  if (state.errorMessage) {
    const err = document.createElement('div');
    err.className = 'error-box';
    err.innerHTML = `<div>${state.errorMessage}</div><button>Повторить</button>`;
    err.querySelector('button').addEventListener('click', () => loadForecast());
    wrap.appendChild(err);
    return wrap;
  }

  // location line
  const loc = document.createElement('div');
  loc.style.cssText = 'font-size:13px;color:var(--muted);margin-bottom:12px;';
  loc.textContent = `📍 ${state.locationName} (${state.location.latitude.toFixed(4)}, ${state.location.longitude.toFixed(4)})`;
  wrap.appendChild(loc);

  // best dates
  const bestSection = document.createElement('div');
  bestSection.style.marginBottom = '16px';
  const bt = document.createElement('h2');
  bt.className = 'section-title';
  bt.textContent = 'Три лучшие даты';
  bestSection.appendChild(bt);
  if (state.bestDates.length === 0) {
    const t = document.createElement('div');
    t.style.color = 'var(--muted)';
    t.textContent = 'Нет данных';
    bestSection.appendChild(t);
  } else {
    for (const day of state.bestDates) {
      const btn = document.createElement('button');
      btn.className = 'best-card';
      btn.innerHTML = `
        <div style="font-size:26px;line-height:1;margin-right:4px;">${weatherIcon(day.weather.weatherCode)}</div>
        <div>
          <div class="date">${fmtDate(day.weather.date)}</div>
          <div class="reasons">${day.reasons.slice(0,2).join(' • ')}</div>
        </div>
        <div class="rating rating-${ratingClass(day.rating)}">${day.rating}</div>
      `;
      btn.addEventListener('click', () => openDetail(day));
      bestSection.appendChild(btn);
    }
  }
  wrap.appendChild(bestSection);

  // calendar
  const calSection = document.createElement('div');
  const ct = document.createElement('h2');
  ct.className = 'section-title';
  ct.textContent = 'Календарь';
  calSection.appendChild(ct);
  calSection.appendChild(renderCalendar());
  wrap.appendChild(calSection);

  // far forecast warning
  const warn = document.createElement('div');
  warn.className = 'warning';
  warn.innerHTML = `⚠ Прогноз на срок более 7 дней имеет низкую точность`;
  wrap.appendChild(warn);

  return wrap;
}

function renderCalendar() {
  const cal = document.createElement('div');
  cal.className = 'calendar';

  const header = document.createElement('div');
  header.className = 'cal-header';
  const prev = document.createElement('button');
  prev.className = 'cal-nav';
  prev.textContent = '‹';
  prev.addEventListener('click', () => {
    const d = new Date(state.month);
    d.setMonth(d.getMonth() - 1);
    state.month = d;
    refreshCalendar();
  });
  const title = document.createElement('h3');
  title.textContent = state.month.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
  const next = document.createElement('button');
  next.className = 'cal-nav';
  next.textContent = '›';
  next.addEventListener('click', () => {
    const d = new Date(state.month);
    d.setMonth(d.getMonth() + 1);
    state.month = d;
    refreshCalendar();
  });
  header.appendChild(prev);
  header.appendChild(title);
  header.appendChild(next);
  cal.appendChild(header);

  const grid = document.createElement('div');
  grid.className = 'cal-grid';

  const weekdays = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
  for (const w of weekdays) {
    const wd = document.createElement('div');
    wd.className = 'cal-weekday';
    wd.textContent = w;
    grid.appendChild(wd);
  }

  const year = state.month.getFullYear();
  const month = state.month.getMonth();
  const firstDay = new Date(year, month, 1);
  const leadingEmpty = (firstDay.getDay() + 6) % 7;
  for (let i = 0; i < leadingEmpty; i++) {
    const c = document.createElement('div');
    c.className = 'cal-cell empty';
    grid.appendChild(c);
  }

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month, day);
    const rated = state.ratedDays.find(r => r.weather.date.toDateString() === date.toDateString());
    const cell = document.createElement('div');
    if (rated) {
      cell.className = `cal-cell rated ${ratingClass(rated.rating)}`;
      cell.textContent = String(day);
      cell.addEventListener('click', () => openDetail(rated));
    } else {
      cell.className = 'cal-cell plain';
      cell.textContent = String(day);
    }
    grid.appendChild(cell);
  }

  cal.appendChild(grid);
  return cal;
}

function refreshCalendar() {
  const old = document.querySelector('.calendar');
  if (!old || !old.parentNode) return;
  old.parentNode.replaceChild(renderCalendar(), old);
}

function renderMapView() {
  const wrap = document.createElement('div');
  wrap.className = 'map-view';

  // search
  const searchBox = document.createElement('div');
  searchBox.className = 'search-box';
  const input = document.createElement('input');
  input.className = 'search-input';
  input.type = 'text';
  input.placeholder = 'Поиск города или координаты (lat, lon)…';
  input.value = state.searchQuery;
  input.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    debounceSearch();
  });
  searchBox.appendChild(input);

  const results = document.createElement('ul');
  results.className = 'search-results';
  if (state.searching) {
    const li = document.createElement('li');
    li.textContent = 'Поиск…';
    li.style.color = 'var(--muted)';
    results.appendChild(li);
  } else if (state.searchResults.length) {
    for (const r of state.searchResults) {
      const li = document.createElement('li');
      li.innerHTML = `<div class="name">${r.name}</div><div class="sub">${[r.admin1, r.country].filter(Boolean).join(', ')}</div>`;
      li.addEventListener('click', () => selectCity(r));
      results.appendChild(li);
    }
  }
  searchBox.appendChild(results);
  wrap.appendChild(searchBox);

  // precipitation controls
  const radarBar = document.createElement('div');
  radarBar.className = 'radar-bar';

  const precipBtn = document.createElement('button');
  precipBtn.className = 'radar-toggle' + (state.precip.enabled ? ' active' : '');
  precipBtn.dataset.overlay = 'precip';
  precipBtn.innerHTML = state.precip.enabled ? '🌦 Осадки: вкл' : '🌦 Осадки';
  precipBtn.addEventListener('click', togglePrecip);
  radarBar.appendChild(precipBtn);

  const radarInfo = document.createElement('div');
  radarInfo.className = 'radar-info';
  radarInfo.id = 'radar-info';
  radarInfo.textContent = infoText();
  radarBar.appendChild(radarInfo);

  if (state.precip.enabled) {
    const legend = document.createElement('div');
    legend.className = 'precip-legend';
    legend.innerHTML = `
      <span><i style="background:rgba(120,180,255,0.7)"></i>слабые</span>
      <span><i style="background:rgba(20,90,255,0.8)"></i>умеренные</span>
      <span><i style="background:rgba(160,0,190,0.85)"></i>сильные</span>
    `;
    radarBar.appendChild(legend);
  }
  wrap.appendChild(radarBar);

  // map
  const mapWrap = document.createElement('div');
  mapWrap.className = 'map-wrap';
  const mapDiv = document.createElement('div');
  mapDiv.id = 'map';
  mapWrap.appendChild(mapDiv);
  const hint = document.createElement('div');
  hint.className = 'map-hint';
  hint.textContent = 'Нажмите на карту, чтобы выбрать точку. Или найдите город через поиск.';
  mapWrap.appendChild(hint);
  wrap.appendChild(mapWrap);

  return wrap;
}

function refreshSearchResults() {
  const ul = document.querySelector('.search-results');
  if (!ul) return;
  ul.innerHTML = '';
  if (state.searching) {
    const li = document.createElement('li');
    li.textContent = 'Поиск…';
    li.style.color = 'var(--muted)';
    ul.appendChild(li);
  } else if (state.searchResults.length) {
    for (const r of state.searchResults) {
      const li = document.createElement('li');
      li.innerHTML = `<div class="name">${r.name}</div><div class="sub">${[r.admin1, r.country].filter(Boolean).join(', ')}</div>`;
      li.addEventListener('click', () => selectCity(r));
      ul.appendChild(li);
    }
  }
}

let searchTimer = null;
function debounceSearch() {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(doSearch, 350);
}
function parseCoords(q) {
  const m = q.trim().match(/^(-?\d+(?:[.,]\d+)?)\s*[,\s]\s*(-?\d+(?:[.,]\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1].replace(',', '.'));
  const lon = Number(m[2].replace(',', '.'));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

async function doSearch() {
  const q = state.searchQuery.trim();
  if (q.length < 2) {
    state.searchResults = [];
    refreshSearchResults();
    return;
  }
  const coords = parseCoords(q);
  if (coords) {
    state.searchResults = [{
      name: 'Координаты',
      admin1: `${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}`,
      country: '',
      latitude: coords.lat,
      longitude: coords.lon
    }];
    state.searching = false;
    refreshSearchResults();
    return;
  }
  state.searching = true;
  refreshSearchResults();
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=ru`;
    const res = await fetch(url);
    const data = await res.json();
    state.searchResults = data.results || [];
  } catch {
    state.searchResults = [];
  }
  state.searching = false;
  refreshSearchResults();
}

function selectCity(r) {
  const name = r.name === 'Координаты'
    ? `${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)}`
    : r.name;
  saveLocation(r.latitude, r.longitude, name);
  state.searchQuery = '';
  state.searchResults = [];
  state.currentTab = 'forecast';
  render();
  loadForecast();
  updateMarker();
}

function precipInfoText() {
  const p = state.precip;
  if (p.loading) return 'Загрузка прогноза осадков…';
  if (!p.times.length) return 'Осадки (прогноз) недоступны';
  return `Осадки на ${p.times[p.index]}`;
}

function infoText() {
  if (state.precip.enabled) return precipInfoText();
  return 'Прогноз осадков по модели Open-Meteo на 12 часов вперёд.';
}

function updateOverlayUI() {
  const precipBtn = document.querySelector('[data-overlay="precip"]');
  if (precipBtn) {
    precipBtn.classList.toggle('active', state.precip.enabled);
    precipBtn.innerHTML = state.precip.enabled ? '🌦 Осадки: вкл' : '🌦 Осадки';
  }
  const info = document.getElementById('radar-info');
  if (info) info.textContent = infoText();

  const bar = document.querySelector('.radar-bar');
  let legend = document.querySelector('.precip-legend');
  if (state.precip.enabled && bar && !legend) {
    legend = document.createElement('div');
    legend.className = 'precip-legend';
    legend.innerHTML = `
      <span><i style="background:rgba(120,180,255,0.7)"></i>слабые</span>
      <span><i style="background:rgba(20,90,255,0.8)"></i>умеренные</span>
      <span><i style="background:rgba(160,0,190,0.85)"></i>сильные</span>
    `;
    bar.appendChild(legend);
  } else if (!state.precip.enabled && legend) {
    legend.remove();
  }
}

function precipColor(v) {
  if (v <= 0.05) return null;
  if (v < 0.3) return 'rgba(120,180,255,0.35)';
  if (v < 0.8) return 'rgba(60,140,255,0.45)';
  if (v < 1.5) return 'rgba(20,90,255,0.55)';
  if (v < 3) return 'rgba(90,0,220,0.6)';
  return 'rgba(160,0,190,0.7)';
}

async function loadPrecip() {
  const p = state.precip;
  p.loading = true;
  updateOverlayUI();
  try {
    const GRID = 8;
    const LAT_SPAN = 2.4;
    const LON_SPAN = 3.2;
    const south = state.location.latitude - LAT_SPAN / 2;
    const north = state.location.latitude + LAT_SPAN / 2;
    const west = state.location.longitude - LON_SPAN / 2;
    const east = state.location.longitude + LON_SPAN / 2;

    const lats = [];
    const lons = [];
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        lats.push((south + (r + 0.5) * LAT_SPAN / GRID).toFixed(4));
        lons.push((west + (c + 0.5) * LON_SPAN / GRID).toFixed(4));
      }
    }

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats.join(',')}&longitude=${lons.join(',')}&hourly=precipitation&forecast_hours=12&timezone=auto`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('bad response');
    const data = await res.json();
    const arr = Array.isArray(data) ? data : [data];
    const times = (arr[0]?.hourly?.time || []).map(t => t.split('T')[1].slice(0, 5));

    const cell = 32;
    const frames = [];
    for (let h = 0; h < times.length; h++) {
      const canvas = document.createElement('canvas');
      canvas.width = GRID * cell;
      canvas.height = GRID * cell;
      const ctx = canvas.getContext('2d');
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          const idx = r * GRID + c;
          const v = arr[idx]?.hourly?.precipitation?.[h] ?? 0;
          const color = precipColor(v);
          if (color) {
            ctx.fillStyle = color;
            ctx.fillRect(c * cell, r * cell, cell, cell);
          }
        }
      }
      frames.push(canvas.toDataURL('image/png'));
    }

    p.frames = frames;
    p.times = times;
    p.bounds = [[south, west], [north, east]];
    p.index = 0;
    p.loading = false;
    showPrecipFrame(0);
    startPrecipAnimation();
  } catch (e) {
    p.loading = false;
    const info = document.getElementById('radar-info');
    if (info) info.textContent = 'Не удалось загрузить прогноз осадков';
  }
}

function showPrecipFrame(index) {
  const p = state.precip;
  if (!state.map || !p.frames.length) return;
  p.index = ((index % p.frames.length) + p.frames.length) % p.frames.length;
  const url = p.frames[p.index];
  if (p.layer) {
    p.layer.setUrl(url);
  } else {
    p.layer = L.imageOverlay(url, p.bounds, {
      opacity: 0.65,
      zIndex: 10,
      interactive: false
    }).addTo(state.map);
  }
  updateOverlayUI();
}

function startPrecipAnimation() {
  stopPrecipAnimation();
  state.precip.timer = setInterval(() => {
    if (!state.map || !state.precip.frames.length) return;
    showPrecipFrame(state.precip.index + 1);
  }, 900);
}

function stopPrecipAnimation() {
  if (state.precip.timer) {
    clearInterval(state.precip.timer);
    state.precip.timer = null;
  }
}

function togglePrecip() {
  const p = state.precip;
  p.enabled = !p.enabled;
  if (p.enabled) {
    if (!p.frames.length) loadPrecip();
    else { showPrecipFrame(p.index); startPrecipAnimation(); }
  } else {
    stopPrecipAnimation();
    if (p.layer && state.map) state.map.removeLayer(p.layer);
    p.layer = null;
  }
  updateOverlayUI();
}

function cleanupMap() {
  stopPrecipAnimation();
  if (state.map) {
    try { state.map.remove(); } catch (e) {}
    state.map = null;
    state.marker = null;
  }
  state.precip.layer = null;
}

function updateMarker() {
  if (!state.map || !window.L) return;
  const lat = state.location.latitude;
  const lon = state.location.longitude;
  if (state.marker) {
    state.marker.setLatLng([lat, lon]);
  } else {
    state.marker = L.marker([lat, lon]).addTo(state.map);
  }
  state.map.setView([lat, lon], state.map.getZoom() || 12);
}

function initMap() {
  if (!window.L) return;
  const container = document.getElementById('map');
  if (!container) return;
  // If map already bound to this container, just refresh.
  if (state.map && state.map.getContainer() === container) {
    state.map.invalidateSize();
    updateMarker();
    return;
  }
  // Remove old map instance if bound to a detached container.
  if (state.map) {
    try { state.map.remove(); } catch (e) {}
    state.map = null;
    state.marker = null;
  }
  state.map = L.map(container, { attributionControl: false }).setView([state.location.latitude, state.location.longitude], 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: ''
  }).addTo(state.map);
  state.marker = L.marker([state.location.latitude, state.location.longitude]).addTo(state.map);
  state.map.on('click', (e) => {
    const { lat, lng } = e.latlng;
    saveLocation(lat, lng, null);
    state.locationName = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    localStorage.setItem('location.name', state.locationName);
    updateMarker();
    loadForecast();
    state.currentTab = 'forecast';
    render();
  });
  // Ensure tiles render after container is visible.
  setTimeout(() => { if (state.map) state.map.invalidateSize(); }, 100);

  // Restore precipitation overlay if it was enabled.
  if (state.precip.enabled) {
    if (!state.precip.frames.length) loadPrecip();
    else { showPrecipFrame(state.precip.index); startPrecipAnimation(); }
  }
}

// --- modals ---
function openDetail(day) {
  state.selectedDay = day;
  const d = day;
  document.getElementById('detail-title').textContent = fmtDateFull(d.weather.date);
  document.getElementById('detail-rating').textContent = `${d.rating}/100`;
  document.getElementById('detail-rating').className = `rating-${ratingClass(d.rating)}`;
  const list = document.getElementById('detail-list');
  list.innerHTML = `
    <div class="detail-row"><span class="label">Погода</span><span class="value">${weatherIcon(d.weather.weatherCode)} ${weatherText(d.weather.weatherCode)}</span></div>
    <div class="detail-row"><span class="label">Температура</span><span class="value">${Math.round(d.weather.tempMin)}…${Math.round(d.weather.tempMax)} °C</span></div>
    <div class="detail-row"><span class="label">Осадки</span><span class="value">${d.weather.precipitationSum.toFixed(1)} мм, вероятность ${d.weather.precipitationProbability}%</span></div>
    <div class="detail-row"><span class="label">Ветер</span><span class="value">${Math.round(d.weather.windSpeedMax)} км/ч, порывы до ${Math.round(d.weather.windGustsMax)} км/ч</span></div>
  `;
  const reasons = document.getElementById('detail-reasons');
  reasons.innerHTML = d.reasons.map(r => `<li>${r}</li>`).join('');
  const far = document.getElementById('detail-far');
  far.style.display = d.isFarForecast ? 'flex' : 'none';

  // hourly forecast for this day with per-hour rating
  const hourlyEl = document.getElementById('detail-hourly');
  const bestEl = document.getElementById('detail-best-hours');
  hourlyEl.innerHTML = '';
  bestEl.innerHTML = '';

  const dayStart = startOfDay(d.weather.date);
  const hours = state.hourly.filter(h => startOfDay(h.date).getTime() === dayStart.getTime());

  if (hours.length === 0) {
    hourlyEl.innerHTML = '<div style="color:var(--muted);font-size:13px;">Нет данных по часам</div>';
    bestEl.innerHTML = '<div style="color:var(--muted);font-size:13px;">Нет данных по часам</div>';
  } else {
    const ratedHours = hours.map(h => ({ ...h, ...rateHour(h) }));

    // Выбираем лучшие часы в светлое время (6:00–21:00), если их мало — из всех.
    const daylight = ratedHours.filter(h => h.hour >= 6 && h.hour <= 21);
    const pool = daylight.length >= 3 ? daylight : ratedHours;
    const bestHours = [...pool].sort((a, b) => b.rating - a.rating).slice(0, 3);

    for (const h of bestHours) {
      const item = document.createElement('div');
      item.className = 'best-hour';
      item.innerHTML = `
        <div class="bh-time">${h.time}</div>
        <div class="bh-ic">${weatherIcon(h.weatherCode)}</div>
        <div class="bh-desc">${h.reasons.slice(0, 2).join(' • ')}</div>
        <div class="bh-rating rating-${ratingClass(h.rating)}">${h.rating}</div>
      `;
      bestEl.appendChild(item);
    }

    for (const h of ratedHours) {
      const item = document.createElement('div');
      item.className = `hourly-item ${ratingClass(h.rating)}`;
      item.innerHTML = `
        <div class="h">${h.time}</div>
        <div class="ic">${weatherIcon(h.weatherCode)}</div>
        <div class="t">${Math.round(h.temperature)}°</div>
        <div class="p">${h.precipitation.toFixed(1)} мм</div>
        <div class="hr">${h.rating}</div>
      `;
      hourlyEl.appendChild(item);
    }
  }

  document.getElementById('detail-modal').classList.add('open');
}
function closeDetail() {
  document.getElementById('detail-modal').classList.remove('open');
}

function initModals() {
  document.getElementById('detail-close').addEventListener('click', closeDetail);
  const dm = document.getElementById('detail-modal');
  if (dm) {
    dm.addEventListener('click', (e) => {
      if (e.target.id === 'detail-modal') dm.classList.remove('open');
    });
  }
}

// --- snow ---
function createSnowflakePath(detailed) {
  const path = new Path2D();
  const point = (angle, distance) => [Math.cos(angle) * distance, Math.sin(angle) * distance];
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3;
    path.moveTo(0, 0);
    path.lineTo(...point(angle, 1));
    for (const distance of detailed ? [0.4, 0.7] : [0.58]) {
      const [x, y] = point(angle, distance);
      const length = detailed ? 0.24 : 0.3;
      for (const side of [-1, 1]) {
        const branchAngle = angle + side * Math.PI / 3;
        path.moveTo(x, y);
        path.lineTo(x + Math.cos(branchAngle) * length, y + Math.sin(branchAngle) * length);
      }
    }
  }
  return path;
}

function createHorsePath() {
  return new Path2D(
    'M 13 20 C 8 17 5 20 3 26 C 2 29 1 31 0 32 ' +
    'C 6 32 8 28 9 24 C 10 22 12 22 14 23 ' +
    'C 13 27 15 30 18 32 L 16 37 L 11 44 L 15 45 ' +
    'L 21 39 L 24 32 L 29 32 L 28 38 L 25 44 L 29 45 ' +
    'L 33 39 L 35 32 L 39 30 L 42 36 L 47 39 L 49 37 ' +
    'L 45 33 L 44 27 C 47 23 47 20 49 17 L 54 19 ' +
    'C 57 19 60 16 59 14 L 54 10 L 51 8 L 50 3 L 47 7 ' +
    'L 44 5 L 44 10 L 41 12 L 42 13 L 38 17 ' +
    'C 33 20 27 17 22 17 C 18 16 15 17 13 20 Z'
  );
}

function startSnow() {
  const canvas = document.getElementById('snow');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  let w = window.innerWidth;
  let h = window.innerHeight;
  const paths = [createSnowflakePath(false), createSnowflakePath(true)];
  const horsePath = createHorsePath();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const flakes = [];
  const horses = [];
  const snowGrains = [];
  let particles = [];

  function createSnowGrain() {
    const depth = Math.random();
    return {
      isGrain: true,
      x: Math.random() * w,
      y: Math.random() * h,
      depth,
      r: 0.55 + depth * 1.45 + Math.random() * 0.35,
      speed: 8 + depth * 22 + Math.random() * 5,
      drift: (Math.random() * 2 - 1) * (2 + depth * 4),
      phase: Math.random() * Math.PI * 2,
      opacity: 0.2 + depth * 0.4 + Math.random() * 0.1
    };
  }

  function createFlake() {
    const depth = Math.random();
    return {
      x: Math.random() * w,
      y: Math.random() * h,
      depth,
      r: 2.8 + depth * 8 + Math.random() * 1.5,
      speed: 10 + depth * 24 + Math.random() * 6,
      drift: (Math.random() * 2 - 1) * (3 + depth * 5),
      phase: Math.random() * Math.PI * 2,
      angle: Math.random() * Math.PI * 2,
      spin: (0.08 + Math.random() * 0.3) * (Math.random() < 0.5 ? -1 : 1),
      tiltPhase: Math.random() * Math.PI * 2,
      turnRate: 0.4 + Math.random() * 0.6,
      opacity: 0.18 + depth * 0.43 + Math.random() * 0.1,
      detailed: depth > 0.55 ? 1 : 0
    };
  }

  function createHorse() {
    const depth = 0.5 + Math.random() * 0.4;
    return {
      isHorse: true,
      x: Math.random() * w,
      y: Math.random() * h,
      depth,
      r: 11 + depth * 7,
      speed: 10 + depth * 24,
      drift: (Math.random() * 2 - 1) * 6,
      phase: Math.random() * Math.PI * 2,
      angle: 0,
      tiltPhase: Math.random() * Math.PI * 2,
      turnRate: 0.4 + Math.random() * 0.4,
      opacity: 0.45 + Math.random() * 0.25,
      facing: Math.random() < 0.5 ? -1 : 1
    };
  }

  function resizeFlakes() {
    const count = Math.min(26, Math.max(10, Math.round(w * h / 22000)));
    while (flakes.length < count) flakes.push(createFlake());
    flakes.sort((a, b) => a.depth - b.depth);
    if (flakes.length > count) flakes.length = count;
    const horseCount = w < 540 ? 1 : 2;
    while (horses.length < horseCount) horses.push(createHorse());
    horses.length = horseCount;
    const grainCount = Math.min(110, Math.max(22, Math.round(w * h / 8500)));
    while (snowGrains.length < grainCount) snowGrains.push(createSnowGrain());
    snowGrains.length = grainCount;
    particles = [...snowGrains, ...flakes, ...horses].sort((a, b) => a.depth - b.depth);
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    for (const f of particles) {
      if (f.isGrain) {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${f.opacity})`;
        ctx.fill();
        continue;
      }
      ctx.save();
      ctx.translate(f.x, f.y);
      // Project a tilted snow crystal onto the canvas as it turns in space.
      const tiltX = Math.sin(f.tiltPhase) * (f.isHorse ? 0.3 : 1.15);
      const tiltY = Math.sin(f.tiltPhase * 0.73 + f.phase) * (f.isHorse ? 0.55 : 0.95);
      const cosX = Math.cos(tiltX), sinX = Math.sin(tiltX);
      const cosY = Math.cos(tiltY), sinY = Math.sin(tiltY);
      const cosZ = Math.cos(f.angle), sinZ = Math.sin(f.angle);
      ctx.transform(
        cosY * cosZ, cosY * sinZ,
        sinX * sinY * cosZ - cosX * sinZ,
        sinX * sinY * sinZ + cosX * cosZ,
        0, 0
      );
      if (f.isHorse) {
        const scale = f.r * 2 / 60;
        ctx.scale(scale * f.facing, scale);
        ctx.translate(-30, -24);
        ctx.fillStyle = `rgba(224,242,255,${f.opacity})`;
        ctx.fill(horsePath);
        ctx.beginPath();
        ctx.arc(52, 12, 1.1, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(35,55,70,0.8)';
        ctx.fill();
      } else {
        ctx.scale(f.r, f.r);
        ctx.strokeStyle = `rgba(224,242,255,${f.opacity})`;
        ctx.lineWidth = Math.max(0.85 / f.r, 0.12);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke(paths[f.detailed]);
      }
      ctx.restore();
    }
  }

  let animationId = null;
  let lastTime = null;
  function frame(time) {
    const dt = lastTime === null ? 0 : Math.min((time - lastTime) / 1000, 0.05);
    lastTime = time;
    for (const f of particles) {
      f.phase += dt * 0.9;
      f.y += f.speed * dt;
      f.x += (f.drift + Math.sin(f.phase) * (3 + f.depth * 6)) * dt;
      if (!f.isGrain) {
        f.tiltPhase += dt * f.turnRate;
        if (f.isHorse) f.angle = Math.sin(f.phase * 0.8) * 0.28;
        else f.angle += f.spin * dt;
      }
      if (f.y > h + f.r) { f.y = -f.r; f.x = Math.random() * w; }
      if (f.x > w + f.r) f.x = -f.r;
      if (f.x < -f.r) f.x = w + f.r;
    }
    draw();
    animationId = requestAnimationFrame(frame);
  }
  function updateAnimation() {
    if (animationId !== null) cancelAnimationFrame(animationId);
    animationId = null;
    lastTime = null;
    if (!document.hidden && !reducedMotion.matches) animationId = requestAnimationFrame(frame);
    else draw();
  }
  function resize() {
    w = window.innerWidth;
    h = window.innerHeight;
    resizeFlakes();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  }
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', updateAnimation);
  reducedMotion.addEventListener('change', updateAnimation);
  resize();
  updateAnimation();
}

// --- init ---
loadLocation();
render();
initModals();
startSnow();
loadForecast();
