// Порт RatingEngine из iOS-приложения
export function rateDay(day, previousDays) {
  let score = 100;
  const reasons = [];

  const prob = day.precipitationProbability;
  if (prob >= 70) { score -= 30; reasons.push(`Высокая вероятность осадков (${prob}%)`); }
  else if (prob >= 40) { score -= 15; reasons.push(`Возможны осадки (${prob}%)`); }
  else { reasons.push(`Низкая вероятность осадков (${prob}%)`); }

  const precip = day.precipitationSum;
  if (precip >= 5) {
    score -= Math.min(25, precip * 4);
    reasons.push(`Ожидается ${precip.toFixed(1)} мм осадков`);
  } else if (precip >= 1) {
    score -= precip * 2;
    reasons.push(`Небольшие осадки (${precip.toFixed(1)} мм)`);
  } else {
    reasons.push('Осадков не ожидается');
  }

  const avgTemp = (day.tempMax + day.tempMin) / 2;
  if (avgTemp < 5) { score -= 25; reasons.push(`Холодно (${Math.round(avgTemp)}°C)`); }
  else if (avgTemp < 12) { score -= 10; reasons.push(`Прохладно (${Math.round(avgTemp)}°C)`); }
  else if (avgTemp <= 24) { reasons.push(`Комфортная температура (${Math.round(avgTemp)}°C)`); }
  else if (avgTemp <= 30) { score -= 8; reasons.push(`Жарковато (${Math.round(avgTemp)}°C)`); }
  else { score -= 20; reasons.push(`Сильная жара (${Math.round(avgTemp)}°C)`); }

  if (day.windSpeedMax >= 30) { score -= 20; reasons.push(`Сильный ветер (${Math.round(day.windSpeedMax)} км/ч)`); }
  else if (day.windSpeedMax >= 18) { score -= 8; reasons.push(`Умеренный ветер (${Math.round(day.windSpeedMax)} км/ч)`); }
  else { reasons.push(`Слабый ветер (${Math.round(day.windSpeedMax)} км/ч)`); }

  if (day.windGustsMax >= 45) { score -= 15; reasons.push(`Опасные порывы до ${Math.round(day.windGustsMax)} км/ч`); }
  else if (day.windGustsMax >= 30) { score -= 5; reasons.push(`Порывы до ${Math.round(day.windGustsMax)} км/ч`); }

  const recentPrecip = previousDays.slice(-2).reduce((a, d) => a + d.precipitationSum, 0);
  if (recentPrecip >= 10) { score -= 15; reasons.push('Предыдущие дни были влажными (грязь)'); }
  else if (recentPrecip >= 3) { score -= 5; reasons.push('Недавно были осадки'); }
  else { reasons.push('Предыдущие дни сухие'); }

  const final = Math.max(0, Math.min(100, Math.round(score)));
  return { rating: final, reasons };
}

export function rateHour(hour) {
  let score = 100;
  const reasons = [];

  const prob = hour.precipitationProbability ?? 0;
  if (prob >= 70) { score -= 30; reasons.push(`Высокая вероятность осадков (${prob}%)`); }
  else if (prob >= 40) { score -= 15; reasons.push(`Возможны осадки (${prob}%)`); }
  else { reasons.push(`Низкая вероятность осадков (${prob}%)`); }

  const precip = hour.precipitation ?? 0;
  if (precip >= 5) { score -= 25; reasons.push(`Сильные осадки (${precip.toFixed(1)} мм)`); }
  else if (precip >= 1) { score -= precip * 2; reasons.push(`Небольшие осадки (${precip.toFixed(1)} мм)`); }
  else { reasons.push('Без осадков'); }

  const t = hour.temperature ?? 0;
  if (t < 0) { score -= 25; reasons.push(`Мороз (${Math.round(t)}°C)`); }
  else if (t < 5) { score -= 20; reasons.push(`Холодно (${Math.round(t)}°C)`); }
  else if (t < 12) { score -= 10; reasons.push(`Прохладно (${Math.round(t)}°C)`); }
  else if (t <= 24) { reasons.push(`Комфортно (${Math.round(t)}°C)`); }
  else if (t <= 30) { score -= 8; reasons.push(`Жарковато (${Math.round(t)}°C)`); }
  else { score -= 20; reasons.push(`Жара (${Math.round(t)}°C)`); }

  const wind = hour.windSpeed ?? 0;
  if (wind >= 30) { score -= 20; reasons.push(`Сильный ветер (${Math.round(wind)} км/ч)`); }
  else if (wind >= 18) { score -= 8; reasons.push(`Умеренный ветер (${Math.round(wind)} км/ч)`); }

  const gusts = hour.windGusts ?? 0;
  if (gusts >= 45) { score -= 15; reasons.push(`Опасные порывы (${Math.round(gusts)} км/ч)`); }
  else if (gusts >= 30) { score -= 5; reasons.push(`Порывы (${Math.round(gusts)} км/ч)`); }

  const code = hour.weatherCode ?? 0;
  if ([95, 96, 99].includes(code)) { score -= 40; reasons.push('Гроза'); }
  else if ([65, 67, 82].includes(code)) { score -= 25; reasons.push('Сильный дождь'); }
  else if ([71, 73, 75, 77, 85, 86].includes(code)) { score -= 20; reasons.push('Снег'); }
  else if ([45, 48].includes(code)) { score -= 15; reasons.push('Туман'); }
  else if ([51, 53, 55, 56, 57, 61, 63, 66, 80, 81].includes(code)) { score -= 8; reasons.push('Дождь/морось'); }

  if (hour.hour >= 22 || hour.hour <= 5) { score -= 25; reasons.push('Тёмное время суток'); }
  else if (hour.hour === 6 || hour.hour >= 20) { score -= 8; reasons.push('Сумерки'); }

  const final = Math.max(0, Math.min(100, Math.round(score)));
  return { rating: final, reasons };
}

export function ratingColor(rating) {
  if (rating >= 70) return 'green';
  if (rating >= 40) return 'orange';
  return 'red';
}