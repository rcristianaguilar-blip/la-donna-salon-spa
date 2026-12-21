import { createClient } from "@supabase/supabase-js";
import { projectUrl, publishableKey, siteUrl } from "./public-config";
import type { Professional, Service } from "../data/salon";
import type { Appointment, Client } from "./agenda";

export const setupPassword =
  typeof window !== "undefined" &&
  /(?:^#|&)type=(invite|recovery)(?:&|$)/.test(window.location.hash);
export const expiredLink =
  typeof window !== "undefined" &&
  (/(?:#|&)error=/.test(window.location.hash) ||
    new URLSearchParams(window.location.search).has("error"));
if (!publishableKey.startsWith("sb_publishable_"))
  throw new Error("Usa únicamente la clave publicable.");
export const supabase = createClient(projectUrl, publishableKey, {
  auth: {
    storageKey: "ld-secure-session-v2",
    persistSession: false,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
export const redirect = () => siteUrl;
export type Status = "pendiente" | "confirmada" | "cancelada" | "completada";
export type RecordRow = {
  id: string;
  revision: number;
  staff_id: string;
  service_id: string;
  staff_name: string;
  service_name: string;
  client_name: string;
  phone: string;
  starts: string;
  ends: string;
  duration: number;
  price: number | null;
  status: Status;
  created_at: string;
  history?: (RecordRow & { happened_at: string })[];
};
export type Booking = Appointment & {
  revision: number;
  client: Client;
  staffName: string;
  serviceName: string;
  price: number | null;
  status: Status;
  history: (RecordRow & { happened_at: string })[];
  starts: string;
};
export type Shift = {
  staff_id: string;
  weekday: number;
  enabled: boolean;
  opens: number;
  closes: number;
  pause_start: number | null;
  pause_end: number | null;
};
export type Block = {
  id: string;
  staff_id: string;
  starts: string;
  ends: string;
  reason: string;
};
export type Catalog = {
  staff: Professional[];
  services: Service[];
  rules: { notice_minutes: number; horizon_days: number };
};
export type Settings = Catalog & { shifts: Shift[]; blocks: Block[] };
export type Account = { admin: boolean; profile: Client | null };
export type Slot = { day: string; time: number; available: boolean };
export const stamp = (iso: string) =>
  new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Lima",
  }).format(new Date(iso));
export const money = (value?: number | null) =>
  value == null ? "Por definir" : "S/ " + Number(value).toFixed(2);
import { currentMoment } from "./agenda";
export function mapped(b: RecordRow): Booking {
  const { date, time } = currentMoment("America/Lima", new Date(b.starts));
  return {
    id: b.id,
    date,
    time,
    duration: b.duration,
    serviceId: b.service_id,
    staffId: b.staff_id,
    client: { name: b.client_name, phone: b.phone },
    staffName: b.staff_name,
    serviceName: b.service_name,
    price: b.price,
    status: b.status,
    revision: b.revision,
    history: b.history ?? [],
    starts: b.starts,
  };
}
export const messages: Record<string, string> = {
  LD_AUTH: "Inicia sesión con la cuenta del salón.",
  LD_LINK:
    "El enlace ya venció o no es válido. Revisa el enlace que guardaste.",
  LD_LIMIT:
    "Hay varias solicitudes seguidas. Espera un minuto antes de volver a intentar.",
  LD_TAKEN: "Ese horario ya no está disponible. Elige otra hora.",
  LD_STALE: "La reserva cambió. Actualiza la lista y vuelve a intentarlo.",
  LD_FORBIDDEN: "No tienes permiso para realizar esta operación.",
  LD_TERMS:
    "El servicio cambió. Vuelve a elegirlo para revisar el precio y la duración.",
  LD_INACTIVE: "Este profesional o servicio ya no está disponible. Elige otro.",
  LD_NOTICE: "El plazo para cambiar o cancelar esta cita terminó.",
  LD_FUTURE:
    "Hay citas en ese horario. Reprográmalas o cancélalas antes de continuar.",
  LD_INVALID: "Revisa los datos, la hora y el estado de la cita.",
  "23514": "Revisa los datos y los intervalos de atención.",
  "23P01": "Ese horario ya no está disponible. Elige otra hora.",
  "42501": "Inicia sesión con una cuenta autorizada.",
  PGRST301: "Tu sesión venció. Vuelve a iniciar sesión.",
};
export function explain(e: unknown) {
  const err = e as { message?: string; code?: string };
  return (
    messages[err.message ?? ""] ||
    messages[err.code ?? ""] ||
    "No se pudo verificar el resultado. Consulta tus reservas y vuelve a intentarlo."
  );
}
export async function rpc<T>(name: string, q?: object): Promise<T> {
  const { data, error } = await supabase.rpc(
    "ld_" + name,
    q === undefined ? {} : { q },
  );
  if (error) throw error;
  return data as T;
}
export const getSettings = () => rpc<Settings>("settings");
export const getCatalog = () => rpc<Catalog>("catalog");
export const listRows = async (q: object) =>
  (await rpc<RecordRow[]>("list", q)).map(mapped);
export const changeStatus = (b: Booking, status: Status) =>
  rpc<RecordRow>("status", { id: b.id, revision: b.revision, status });
export const manage = (data: object) => rpc("manage", data);
export const week = (
  staff: string,
  service: string,
  day: string,
  id?: string,
  token?: string,
) =>
  rpc<Slot[]>("slots", {
    staff,
    service,
    day,
    id: token ? undefined : id,
    token,
  });
export const normalizedPhone = (phone: string) =>
  phone.replace(/[\s()-]/g, "").replace(/^\+51/, "");

const validKey = /^[a-f0-9]{64}$/;
export function privateURL(key: string) {
  if (!validKey.test(key)) throw Error("LD_LINK");
  return siteUrl + "#reserva=" + key;
}
export function parseLink(input: string) {
  const value = input.trim();
  const prefix = siteUrl + "#reserva=";
  if (!value.startsWith(prefix)) return "";
  const key = value.slice(prefix.length);
  return validKey.test(key) ? key : "";
}
export const readGuest = async (token: string) =>
  mapped(await rpc<RecordRow>("guest", { action: "view", token }));
export const cancelGuest = async (token: string, revision: number) =>
  mapped(await rpc<RecordRow>("guest", { action: "cancel", token, revision }));
export async function saveGuest(data: object, token?: string) {
  const result = await rpc<RecordRow & { token?: string }>("guest", {
    ...data,
    action: token ? "move" : "create",
    token,
  });
  const key = token || result.token;
  if (!key || !validKey.test(key)) throw Error("LD_LINK");
  return { entry: mapped(result), key };
}
