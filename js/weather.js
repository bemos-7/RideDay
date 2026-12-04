export async function fetchHourly(latitude, longitude, days = 16) {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    hourly: 'temperature_2m,precipitation,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m',
    timezone: 'auto',
    forecast_days: String(days)
  });
  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('bad response');
  const data = await res.json();
  const h = data.hourly;
  const count = h.time.length;
  const result = [];
  for (let i = 0; i < count; i++) {
    const t = h.time[i]; // "YYYY-MM-DDTHH:00"
    const [datePart, timePart] = t.split('T');
    const [y, m, d] = datePart.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const hour = Number(timePart.split(':')[0]);
    result.push({
      date,
      hour,
      time: timePart.slice(0,5),
      temperature: h.temperature_2m?.[i] ?? 0,
      precipitation: h.precipitation?.[i] ?? 0,
      precipitationProbability: h.precipitation_probability?.[i] ?? 0,
      weatherCode: h.weather_code?.[i] ?? 0,
      windSpeed: h.wind_speed_10m?.[i] ?? 0,
      windGusts: h.wind_gusts_10m?.[i] ?? 0
    });
  }
  return result;
}

const MODELS = [
  { id: 'ecmwf_ifs025', name: 'ECMWF' },
  { id: 'gfs_seamless', name: 'GFS' },
  { id: 'icon_seamless', name: 'ICON' }
];

export async function fetchMultiModel(latitude, longitude, days = 16) {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max',
    models: MODELS.map(m => m.id).join(','),
    timezone: 'auto',
    forecast_days: String(days)
  });
  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('bad response');
  const data = await res.json();
  const daily = data.daily;
  const count = daily.time.length;
  const result = [];
  for (let i = 0; i < count; i++) {
    const parts = daily.time[i].split('-');
    const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    const perModel = MODELS.map(m => {
      const pick = (field) => {
        const v = daily[`${field}_${m.id}`]?.[i];
        return v === undefined ? null : v;
      };
      const tempMax = pick('temperature_2m_max');
      const tempMin = pick('temperature_2m_min');
      const precipitationSum = pick('precipitation_sum');
      const precipitationProbability = pick('precipitation_probability_max');
      const available = [tempMax, tempMin, precipitationSum, precipitationProbability].every(v => v !== null);
      return {
        id: m.id,
        name: m.name,
        available,
        weather: {
          date,
          weatherCode: pick('weather_code') ?? 0,
          tempMax,
          tempMin,
          precipitationSum,
          precipitationProbability,
          windSpeedMax: pick('wind_speed_10m_max'),
          windGustsMax: pick('wind_gusts_10m_max')
        }
      };
    });
    result.push({ date, models: perModel });
  }
  return result;
}

export async function fetchForecast(latitude, longitude, days = 16) {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max',
    timezone: 'auto',
    forecast_days: String(days)
  });
  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('bad response');
  const data = await res.json();
  const daily = data.daily;
  const count = daily.time.length;
  const result = [];
  for (let i = 0; i < count; i++) {
    const parts = daily.time[i].split('-');
    const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    result.push({
      date,
      weatherCode: daily.weather_code?.[i] ?? 0,
      tempMax: daily.temperature_2m_max?.[i] ?? 0,
      tempMin: daily.temperature_2m_min?.[i] ?? 0,
      precipitationSum: daily.precipitation_sum?.[i] ?? 0,
      precipitationProbability: daily.precipitation_probability_max?.[i] ?? 0,
      windSpeedMax: daily.wind_speed_10m_max?.[i] ?? 0,
      windGustsMax: daily.wind_gusts_10m_max?.[i] ?? 0
    });
  }
  return result;
}

export function weatherIcon(code) {
  if (code === 0) return '☀️';
  if (code === 1) return '🌤️';
  if (code === 2) return '⛅';
  if (code === 3) return '☁️';
  if (code === 45 || code === 48) return '🌫️';
  if (code >= 51 && code <= 55) return '🌦️';
  if (code === 56 || code === 57) return '🌧️❄️';
  if (code >= 61 && code <= 65) return '🌧️';
  if (code === 66 || code === 67) return '🌧️❄️';
  if (code >= 71 && code <= 75) return '❄️';
  if (code === 77) return '🌨️';
  if (code >= 80 && code <= 82) return '🌦️';
  if (code === 85 || code === 86) return '🌨️';
  if (code === 95) return '⛈️';
  if (code === 96 || code === 99) return '⛈️🌨️';
  return '🌡️';
}

export function weatherText(code) {
  const map = {
    0: 'Ясно', 1: 'Преимущественно ясно', 2: 'Переменная облачность',
    3: 'Пасмурно', 45: 'Туман', 48: 'Изморозь',
    51: 'Слабая морось', 53: 'Морось', 55: 'Сильная морось',
    56: 'Переохлаждённая морось', 57: 'Сильная переохлаждённая морось',
    61: 'Небольшой дождь', 63: 'Дождь', 65: 'Сильный дождь',
    66: 'Переохлаждённый дождь', 67: 'Сильный переохлаждённый дождь',
    71: 'Небольшой снег', 73: 'Снег', 75: 'Сильный снег',
    77: 'Снежные зёрна', 80: 'Небольшие ливни', 81: 'Ливни', 82: 'Сильные ливни',
    85: 'Небольшой снегопад', 86: 'Сильный снегопад',
    95: 'Гроза', 96: 'Гроза с градом', 99: 'Гроза с сильным градом'
  };
  return map[code] || 'Неизвестно';
}