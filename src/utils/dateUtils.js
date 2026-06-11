/**
 * Get the Monday of the week for a given date.
 * If the date is Sunday (getDay() === 0), go back to the previous Monday.
 */
export function getWeekStart(date) {
  const d = new Date(date);
  const day = d.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  // Convert to Monday-based: Mon=0, Tue=1, ..., Sun=6
  const diff = day === 0 ? 6 : day - 1;
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Format date as YYYY-MM-DD
 */
export function formatDate(date) {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Get ISO week number of the year
 */
export function getWeekNumber(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  // Set to nearest Thursday (current date + 4 - current day number, with Sunday as 7)
  d.setDate(d.getDate() + 4 - (d.getDay() || 7));
  const yearStart = new Date(d.getFullYear(), 0, 1);
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return weekNo;
}

/**
 * Get array of 7 dates for a week starting from Monday
 */
export function getWeekDates(mondayDate) {
  const dates = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(mondayDate);
    d.setDate(d.getDate() + i);
    d.setHours(0, 0, 0, 0);
    dates.push(d);
  }
  return dates;
}

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * Format the week range display string
 * e.g. 'May 25 - 31' or 'Dec 28 - Jan 3' (when spanning months)
 */
export function formatWeekRange(mondayDate) {
  const monday = new Date(mondayDate);
  const sunday = new Date(mondayDate);
  sunday.setDate(sunday.getDate() + 6);

  const monMonth = MONTH_NAMES[monday.getMonth()];
  const sunMonth = MONTH_NAMES[sunday.getMonth()];
  const monDay = monday.getDate();
  const sunDay = sunday.getDate();

  const year = sunday.getFullYear();
  return `${monMonth} ${monDay} - ${sunMonth} ${sunDay}, ${year}`;
}

/**
 * Check if a date is today
 */
export function isToday(date) {
  const d = new Date(date);
  const today = new Date();
  return (
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate()
  );
}

const DAY_NAMES = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

/**
 * Get day name abbreviation
 * 0=MON, 1=TUE, ... 6=SUN
 */
export function getDayName(dayIndex) {
  return DAY_NAMES[dayIndex] || '';
}
