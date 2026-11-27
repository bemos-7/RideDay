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

export function ratingColor(rating) {
  if (rating >= 70) return 'green';
  if (rating >= 40) return 'orange';
  return 'red';
}