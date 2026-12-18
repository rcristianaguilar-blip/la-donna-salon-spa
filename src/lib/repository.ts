import type { Appointment } from "./agenda";

export interface ScheduleRepository {
  list(): Appointment[];
  change(update: (current: Appointment[]) => Appointment[]): Promise<Appointment[]>;
  subscribe(listener: () => void): () => void;
}
const key = "la-donna.agenda.v1";
let volatileData: Appointment[] | null = null;
export const isVolatile = () => volatileData !== null;

function isAppointment(value: unknown): value is Appointment {
  if (!value || typeof value !== "object") return false;
  const a = value as Appointment;
  return typeof a.id === "string" && typeof a.staffId === "string" && typeof a.serviceId === "string"
    && /^\d{4}-\d{2}-\d{2}$/.test(a.date) && Number.isInteger(a.time)
    && Number.isInteger(a.duration) && a.duration > 0;
}

// No se guardan nombres ni celulares en el almacenamiento del navegador.
export const schedule: ScheduleRepository = {
  list() {
    if (volatileData) return volatileData;
    try {
      const data: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
      return Array.isArray(data) ? data.filter(isAppointment) : [];
    } catch {
      volatileData = [];
      return volatileData;
    }
  },
  async change(update) {
    const mutate = () => {
      const next = update(this.list());
      if (volatileData) volatileData = next;
      else {
        try { localStorage.setItem(key, JSON.stringify(next)); }
        catch { volatileData = next; }
      }
      return next;
    };
    // Releer y validar bajo el mismo bloqueo evita carreras entre pestañas compatibles.
    return navigator.locks ? navigator.locks.request(key, mutate) : mutate();
  },
  subscribe(listener) {
    const sync = (e: StorageEvent) => { if (!e.key || e.key === key) listener(); };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  },
};
