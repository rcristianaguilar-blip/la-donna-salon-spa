import { useState, useEffect } from "react";
import {
  changeStatus,
  explain,
  listRows,
  money,
  stamp,
  type Booking,
  type Settings,
  type Status,
} from "../lib/repository";
import { useCatalog } from "./Catalog";

type Filter = {
  day?: string;
  staff?: string;
  service?: string;
  status?: string;
};
export function Reservations({
  settings,
  edit,
}: {
  settings?: Settings;
  edit: (b: Booking) => void;
}) {
  const admin = !!settings;
  const { rules } = useCatalog();
  const [filters, setFilters] = useState<Filter>({});
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState<Booking[]>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion((v) => v + 1);
  useEffect(() => {
    let current = true,
      seq = 0;
    async function load() {
      const n = ++seq;
      try {
        const list = await listRows({ ...filters, admin, offset });
        if (current && n === seq) {
          setRows(list);
          setError("");
        }
      } catch (e) {
        if (current && n === seq) {
          setRows(undefined);
          setError(explain(e));
        }
      }
    }
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 30000);
    window.addEventListener("focus", load);
    return () => {
      current = false;
      clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [version, filters, offset, admin]);
  function filter(k: keyof Filter, v: string) {
    setOffset(0);
    setRows(undefined);
    setFilters({ ...filters, [k]: v || undefined });
    setNotice("");
  }
  async function change(b: Booking, status: Status) {
    if (saving) return;
    if (
      !window.confirm(
        "¿Marcar como " +
          status +
          " la cita de " +
          b.client.name +
          " del " +
          stamp(b.starts) +
          "?",
      )
    )
      return;
    setSaving(true);
    try {
      await changeStatus(b, status);
      setNotice("Cita " + status + " · " + stamp(b.starts));
    } catch (e) {
      setNotice(explain(e));
    } finally {
      setSaving(false);
      refresh();
    }
  }
  return (
    <section className="management">
      {settings && (
        <div className="pair">
          <label>
            Fecha
            <input
              type="date"
              value={filters.day ?? ""}
              onChange={(e) => filter("day", e.target.value)}
            />
          </label>
          <label>
            Estado
            <select
              value={filters.status ?? ""}
              onChange={(e) => filter("status", e.target.value)}
            >
              <option value="">Todos</option>
              {["pendiente", "confirmada", "completada", "cancelada"].map(
                (s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ),
              )}
            </select>
          </label>
          <label>
            Profesional
            <select
              value={filters.staff ?? ""}
              onChange={(e) => filter("staff", e.target.value)}
            >
              <option value="">Todos</option>
              {settings.staff.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Servicio
            <select
              value={filters.service ?? ""}
              onChange={(e) => filter("service", e.target.value)}
            >
              <option value="">Todos</option>
              {settings.services.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className="tools">
        {admin && (
          <button
            onClick={() => {
              setFilters({});
              setOffset(0);
              setNotice("");
            }}
          >
            Quitar filtros
          </button>
        )}
        <button onClick={refresh}>Actualizar</button>
      </div>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {!error && !rows && <p className="muted">Consultando citas…</p>}
      {rows?.length === 0 && (
        <p className="muted">No hay reservas para mostrar.</p>
      )}
      {rows?.slice(0, 50).map((b) => {
        const live = b.status === "pendiente" || b.status === "confirmada";
        const future = Date.parse(b.starts) > Date.now();
        const can =
          admin ||
          Date.parse(b.starts) > Date.now() + rules.notice_minutes * 60000;
        return (
          <article key={b.id} className="entry">
            <div className="flex justify-between items-start gap-2">
              <strong>{stamp(b.starts)}</strong>
              <span className="capitalize text-sm">{b.status}</span>
            </div>
            <p>
              {b.serviceName} · {b.duration} min
              {b.price != null && " · " + money(b.price)}
            </p>
            <p>{b.staffName}</p>
            <p>
              {b.client.name} · {b.client.phone}
            </p>
            {admin && (
              <details>
                <summary>Historial de la cita</summary>
                {b.history.map((h) => (
                  <p key={h.revision}>
                    {stamp(h.happened_at)} · {h.status}
                    <br />
                    {h.service_name} con {h.staff_name} · {stamp(h.starts)} ·{" "}
                    {money(h.price)}
                  </p>
                ))}
              </details>
            )}
            {live && can && (
              <div className="tools">
                {admin && b.status === "pendiente" && future && (
                  <button
                    className="highlight"
                    disabled={saving}
                    onClick={() => change(b, "confirmada")}
                  >
                    Confirmar
                  </button>
                )}
                {admin && b.status === "confirmada" && !future && (
                  <button
                    disabled={saving}
                    onClick={() => change(b, "completada")}
                  >
                    Completar
                  </button>
                )}
                <button disabled={saving} onClick={() => edit(b)}>
                  Reprogramar
                </button>
                <button
                  disabled={saving}
                  onClick={() => change(b, "cancelada")}
                >
                  Cancelar cita
                </button>
              </div>
            )}
            {live && !can && <p>El plazo para modificar esta cita terminó.</p>}
          </article>
        );
      })}
      <div className="tools">
        {offset > 0 && (
          <button onClick={() => setOffset(offset - 50)}>Anteriores</button>
        )}
        {rows && rows.length > 50 && (
          <button onClick={() => setOffset(offset + 50)}>Siguientes</button>
        )}
      </div>
      <p className="muted">
        Horas de Lima.
        {!admin &&
          " Puedes cambiar o cancelar " +
            (rules.notice_minutes
              ? "hasta " + rules.notice_minutes + " min antes del inicio."
              : "antes de la cita.")}
      </p>
    </section>
  );
}
