function parseTimeToMinutes(hhmm) {
  if (typeof hhmm !== 'string') return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return null;
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

function formatMinutesTo12Hour(totalMinutes) {
  const hours24 = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const hh = String(hours12).padStart(2, '0');
  const mm = String(mins).padStart(2, '0');
  return `${hh}:${mm} ${period}`;
}

function generateTimeSlots(startHHMM = '09:00', endHHMM = '17:00', intervalMinutes = 30) {
  const start = parseTimeToMinutes(startHHMM);
  const end = parseTimeToMinutes(endHHMM);
  if (start === null || end === null || end <= start) {
    return [];
  }

  const slots = [];
  for (let t = start; t + intervalMinutes <= end; t += intervalMinutes) {
    slots.push(formatMinutesTo12Hour(t));
  }
  return slots;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getWeekdayShort(isoDate) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
  if (!parts) return null;
  const year = parseInt(parts[1], 10);
  const month = parseInt(parts[2], 10) - 1;
  const day = parseInt(parts[3], 10);
  const dateObj = new Date(Date.UTC(year, month, day));
  if (
    dateObj.getUTCFullYear() !== year ||
    dateObj.getUTCMonth() !== month ||
    dateObj.getUTCDate() !== day
  ) {
    return null;
  }
  return DAY_NAMES[dateObj.getUTCDay()];
}

function isDoctorAvailableOnDate(availableDaysStr, isoDate) {
  const weekday = getWeekdayShort(isoDate);
  if (!weekday) return false;
  const days = String(availableDaysStr || '')
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  return days.includes(weekday.toLowerCase());
}

function getTodayIsoDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

module.exports = {
  parseTimeToMinutes,
  generateTimeSlots,
  getWeekdayShort,
  isDoctorAvailableOnDate,
  getTodayIsoDate
};
