const limaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Lima",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function limaDateKey(date: Date): string {
  const parts = limaDateFormatter.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((value) => value.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function orderDateKey(order: { date: string; legacy_date_only: boolean }): string {
  return order.legacy_date_only ? order.date.slice(0, 10) : limaDateKey(new Date(order.date));
}

export function addCalendarDays(dateKey: string, days: number): string {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function orderWeekBounds(now: Date, weekOffset = 0) {
  const today = limaDateKey(now);
  const day = new Date(`${today}T12:00:00Z`).getUTCDay();
  const startStr = addCalendarDays(today, (day === 0 ? -6 : 1 - day) + weekOffset * 7);
  const endStr = addCalendarDays(startStr, 5);
  return {
    startStr,
    endStr,
    queryStart: `${addCalendarDays(startStr, -1)}T00:00:00Z`,
    queryEnd: `${addCalendarDays(endStr, 2)}T00:00:00Z`,
  };
}

export function isInOrderWeek(order: { date: string; legacy_date_only: boolean }, bounds: { startStr: string; endStr: string }): boolean {
  const day = orderDateKey(order);
  return day >= bounds.startStr && day <= bounds.endStr;
}
