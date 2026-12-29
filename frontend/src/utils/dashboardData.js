const iso = date => date.toISOString().slice(0, 10);
const dateUTC = key => new Date(`${key}T12:00:00Z`);
const plusDays = (date, days) => new Date(date.getTime() + days * 86400000);
const mondayIndex = date => (date.getUTCDay() + 6) % 7;

export function dayInKolkata(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = type => parts.find(part => part.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function formatDashboardDate(now = new Date()) {
  const date = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

export function formatDashboardTimestamp(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date);
}

export function activityCalendar(year, activeDates = [], today = dayInKolkata()) {
  const counts = new Map(activeDates.map(item => [item.date, Number(item.count) || 0]));
  const first = new Date(Date.UTC(year, 0, 1, 12));
  const last = new Date(Date.UTC(year, 11, 31, 12));
  const start = plusDays(first, -mondayIndex(first));
  const end = plusDays(last, 6 - mondayIndex(last));
  const weeks = [], months = [];
  for (let week = start; week <= end; week = plusDays(week, 7)) {
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = iso(plusDays(week, index));
      return { date, count: counts.get(date) ?? 0, inYear: date.startsWith(String(year)), future: date > today };
    });
    for (const day of days) if (day.inYear && day.date.endsWith('-01'))
      months.push({ week: weeks.length, label: new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' }).format(dateUTC(day.date)) });
    weeks.push(days);
  }
  return { weeks, months };
}

export function currentWeek(activeDates = [], today = dayInKolkata()) {
  const counts = new Map(activeDates.map(item => [item.date, Number(item.count) || 0]));
  const start = plusDays(dateUTC(today), -mondayIndex(dateUTC(today)));
  return Array.from({ length: 7 }, (_, index) => {
    const date = iso(plusDays(start, index));
    return { date, count: counts.get(date) ?? 0, future: date > today };
  });
}

export function difficultySegments(solved, totals) {
  const levels = ['Easy', 'Medium', 'Hard'];
  const total = levels.reduce((sum, level) => sum + Math.max(0, Number(totals?.[level]) || 0), 0);
  let angle = 0;
  const segments = levels.map(level => {
    const available = Math.max(0, Number(totals?.[level]) || 0);
    const value = Math.min(available, Math.max(0, Number(solved?.[level]) || 0));
    const start = angle;
    angle += total ? value / total * 360 : 0;
    return { level, value, available, start, end: angle, percent: available ? value / available * 100 : 0 };
  });
  return { segments, total, solved: segments.reduce((sum, item) => sum + item.value, 0), remainingStart: angle };
}
