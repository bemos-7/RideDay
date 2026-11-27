import { fetchForecast } from './weather.js';
import { rateDay, ratingColor } from './rating.js';

const DEFAULT_LAT = 42.9849;
const DEFAULT_LON = 47.5047;

const state = {
  location: { latitude: DEFAULT_LAT, longitude: DEFAULT_LON },
  ratedDays: [],
  bestDates: [],
  isLoading: false,
  errorMessage: null,
  month: new Date(),
  selectedDay: null,
  showSettings: false
};

// --- storage ---
function loadLocation() {
  const lat = localStorage.getItem('location.latitude');
  const lon = localStorage.getItem('location.longitude');
  if (lat !== null && lon !== null) {
    state.location = { latitude: Number(lat), longitude: Number(lon) };
  }
}
function saveLocation(lat, lon) {
  localStorage.setItem('location.latitude', String(lat));
  localStorage.setItem('location.longitude', String(lon));
  state.location = { latitude: lat, longitude: lon };
}

// --- helpers ---
function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0,0,0,0);
  return x;
}
function isFar(date) {
  const diff = (startOfDay(date) - startOfDay(new Date())) / 86400000;
  return diff > 7;
}
function ratingClass(r) { return ratingColor(r); }

function fmtDate(d) {
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}
function fmtDateFull(d) {
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}

// --- data ---
async function loadForecast() {
  state.isLoading = true;
  state.errorMessage = null;
  render();
  try {
    const days = await fetchForecast(state.location.latitude, state.location.longitude, 16);
    const rated = [];
    for (let i = 0; i < days.length; i++) {
      const previous = days.slice(0, i);
      const { rating, reasons } = rateDay(days[i], previous);
      rated.push({ weather: days[i], rating, reasons, isFarForecast: isFar(days[i].date) });
    }
    state.ratedDays = rated;
    state.bestDates = [...rated].sort((a,b) => b.rating - a.rating).slice(0,3);
  } catch (e) {
    state.errorMessage = 'Не удалось загрузить прогноз. Проверьте подключение к интернету.';
  }
  state.isLoading = false;
  render();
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
  const settingsBtn = document.createElement('button');
  settingsBtn.className = 'icon-btn';
  settingsBtn.textContent = '⚙';
  settingsBtn.addEventListener('click', () => openSettings());
  topbar.appendChild(settingsBtn);
  container.appendChild(topbar);

  const header = document.createElement('div');
  header.className = 'header';
  header.innerHTML = `<h1>Когда лучше поехать кататься?</h1><p>Лучшие даты для конной прогулки по прогнозу погоды</p>`;
  container.appendChild(header);

  if (state.isLoading) {
    const loading = document.createElement('div');
    loading.className = 'loading';
    loading.innerHTML = `<div class="spinner"></div>Загрузка прогноза…`;
    container.appendChild(loading);
  } else if (state.errorMessage) {
    const err = document.createElement('div');
    err.className = 'error-box';
    err.innerHTML = `<div>${state.errorMessage}</div><button>Повторить</button>`;
    err.querySelector('button').addEventListener('click', () => loadForecast());
    container.appendChild(err);
  } else {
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
    container.appendChild(bestSection);

    // calendar
    const calSection = document.createElement('div');
    const ct = document.createElement('h2');
    ct.className = 'section-title';
    ct.textContent = 'Календарь';
    calSection.appendChild(ct);
    calSection.appendChild(renderCalendar());
    container.appendChild(calSection);

    // far forecast warning
    const warn = document.createElement('div');
    warn.className = 'warning';
    warn.innerHTML = `⚠ Прогноз на срок более 7 дней имеет низкую точность`;
    container.appendChild(warn);
  }

  app.appendChild(container);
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
    render();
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
    render();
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

// --- modals ---
function openSettings() {
  const backdrop = document.getElementById('settings-modal');
  document.getElementById('lat-input').value = state.location.latitude;
  document.getElementById('lon-input').value = state.location.longitude;
  backdrop.classList.add('open');
}
function closeSettings() {
  document.getElementById('settings-modal').classList.remove('open');
}
function openDetail(day) {
  state.selectedDay = day;
  const d = day;
  document.getElementById('detail-title').textContent = fmtDateFull(d.weather.date);
  document.getElementById('detail-rating').textContent = `${d.rating}/100`;
  document.getElementById('detail-rating').className = `rating-${ratingClass(d.rating)}`;
  const list = document.getElementById('detail-list');
  list.innerHTML = `
    <div class="detail-row"><span class="label">Температура</span><span class="value">${Math.round(d.weather.tempMin)}…${Math.round(d.weather.tempMax)} °C</span></div>
    <div class="detail-row"><span class="label">Осадки</span><span class="value">${d.weather.precipitationSum.toFixed(1)} мм, вероятность ${d.weather.precipitationProbability}%</span></div>
    <div class="detail-row"><span class="label">Ветер</span><span class="value">${Math.round(d.weather.windSpeedMax)} км/ч, порывы до ${Math.round(d.weather.windGustsMax)} км/ч</span></div>
    <div class="detail-row"><span class="label">Код погоды</span><span class="value">${d.weather.weatherCode}</span></div>
  `;
  const reasons = document.getElementById('detail-reasons');
  reasons.innerHTML = d.reasons.map(r => `<li>${r}</li>`).join('');
  const far = document.getElementById('detail-far');
  if (d.isFarForecast) {
    far.style.display = 'flex';
  } else {
    far.style.display = 'none';
  }
  document.getElementById('detail-modal').classList.add('open');
}
function closeDetail() {
  document.getElementById('detail-modal').classList.remove('open');
}

// --- init ---
function initModals() {
  document.getElementById('settings-save').addEventListener('click', () => {
    const lat = Number(document.getElementById('lat-input').value);
    const lon = Number(document.getElementById('lon-input').value);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      saveLocation(lat, lon);
      closeSettings();
      loadForecast();
    }
  });
  document.getElementById('settings-close').addEventListener('click', closeSettings);
  document.getElementById('detail-close').addEventListener('click', closeDetail);

  // close on backdrop click
  for (const id of ['settings-modal','detail-modal']) {
    document.getElementById(id).addEventListener('click', (e) => {
      if (e.target.id === id) e.target.classList.remove('open');
    });
  }
}

loadLocation();
initModals();
loadForecast();

// register service worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}