import type { Professional } from "../data/salon";

export type Appointment = {
  id: string;
  staffId: string;
  serviceId: string;
  date: string;
  time: number;
  duration: number;
};
export type Client = { name: string; phone: string };
export type BusinessHours = { open: number; close: number; interval: number; zone: string };
export type Moment = { date: string; time: number };

const two = (n: number) => String(n).padStart(2, "0");
export function currentMoment(zone: string, now = new Date()): Moment {
  const parts = new Intl.DateTimeFormat("es-PE", {
    timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
  }).formatToParts(now);
  const get = (key: string) => parts.find(p => p.type === key)!.value;
  return {
    date: [get("year"), get("month"), get("day")].join("-"),
    time: Number(get("hour")) * 60 + Number(get("minute")) + Number(get("second")) / 60,
  };
}

// Fechas civiles ISO. Se avanza en UTC para no cambiar de día por el huso del dispositivo.
export function addDays(day: string, delta: number) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}
export const displayDate = (day: string, format: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) =>
  new Date(day + "T12:00:00Z").toLocaleDateString("es-PE", { ...format, timeZone: "UTC" });

export const clock = (time: number, period = true) =>
  (Math.floor(time / 60) % 12 || 12) + ":" + two(time % 60) +
  (period ? (time < 720 ? " a. m." : " p. m.") : "");

export const overlaps = (a: number, endA: number, b: number, endB: number) =>
  a < endB && endA > b;

export function slots(
  business: BusinessHours, staff: Professional, day: string, duration: number,
  bookings: Appointment[], now: Moment, editing?: string,
) {
  const taken = bookings.filter(b => b.date === day && b.staffId === staff.id && b.id !== editing);
  const result: { time: number; available: boolean }[] = [];
  if (duration <= 0 || business.interval <= 0) return result;
  for (let time = business.open; time + duration <= business.close; time += business.interval) {
    const end = time + duration;
    const available = (day > now.date || (day === now.date && time >= now.time))
      && !staff.blocked?.some(([from, to]) => overlaps(time, end, from, to))
      && !taken.some(b => overlaps(time, end, b.time, b.time + b.duration));
    result.push({ time, available });
  }
  return result;
}

export function validateClient(client: Client) {
  const name = client.name.trim().replace(/\s+/g, " ");
  const phone = client.phone.replace(/[\s()-]/g, "").replace(/^\+51/, "");
  return {
    name: /^[\p{L}\p{M} .'’\-]+$/u.test(name) && (name.match(/\p{L}/gu)?.length ?? 0) >= 2
      ? "" : "Escribe tu nombre con al menos dos letras.",
    phone: /^9\d{8}$/.test(phone) ? "" : "Ingresa un celular peruano de 9 dígitos que empiece por 9.",
  };
}
