import { useState, useEffect, type FormEvent } from "react";
import {
  getSettings,
  manage,
  explain,
  stamp,
  money,
  type Booking,
  type Settings,
} from "../lib/repository";
import { photo } from "../data/salon";
import { Reservations } from "./Reservations";

const tabs = ["Reservas", "Profesionales", "Servicios", "Horarios", "Reglas"];
type Save = (data: object) => Promise<void>;
type EditorProps = { config: Settings; save: Save };
const days = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
];
const hhmm = (n: number | null) =>
  n == null
    ? ""
    : String(Math.floor(n / 60)).padStart(2, "0") +
      ":" +
      String(n % 60).padStart(2, "0");
function minutes(v: FormDataEntryValue | null) {
  if (!v) return null;
  const [h, m] = String(v).split(":").map(Number);
  return h * 60 + m;
}
export function Admin({
  edit,
  reload,
  signOut,
}: {
  edit: (b: Booking) => void;
  reload: () => void;
  signOut: () => void;
}) {
  const [tab, setTab] = useState(0);
  const [config, setConfig] = useState<Settings>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [version, setVersion] = useState(0);
  const [staff, setStaff] = useState("");
  useEffect(() => {
    let active = true;
    getSettings()
      .then((data) => {
        if (active) setConfig(data);
      })
      .catch((e) => {
        if (active) {
          setConfig(undefined);
          setMessage(explain(e));
        }
      });
    return () => {
      active = false;
    };
  }, [version, tab]);
  const save: Save = async (data) => {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await manage(data);
      setMessage("Cambios guardados.");
      setVersion((v) => v + 1);
      reload();
    } catch (e) {
      setMessage(explain(e));
    } finally {
      setBusy(false);
      window.scrollTo({ top: 0 });
    }
  };
  const selected = staff || config?.staff[0]?.id || "";
  return (
    <section className="management">
      <h1 className="step-title">Administración</h1>
      <div className="tools">
        {tabs.map((title, i) => (
          <button
            key={title}
            aria-pressed={tab === i}
            disabled={busy}
            onClick={() => {
              setMessage("");
              setTab(i);
            }}
          >
            {title}
          </button>
        ))}
      </div>
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      {!config ? (
        message ? (
          <button className="edit" onClick={() => setVersion((v) => v + 1)}>
            Reintentar
          </button>
        ) : (
          <p>Consultando agenda…</p>
        )
      ) : (
        <fieldset disabled={busy} className="min-w-0">
          {tab === 0 && <Reservations settings={config} edit={edit} />}
          {(tab === 1 || tab === 2) && (
            <CatalogEditor
              key={tab + "-" + version}
              config={config}
              save={save}
              staff={tab === 1}
            />
          )}
          {tab === 3 && (
            <>
              <label>
                Profesional
                <select
                  value={selected}
                  onChange={(e) => setStaff(e.target.value)}
                >
                  {config.staff.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              {selected && (
                <Schedule
                  key={selected + version}
                  id={selected}
                  config={config}
                  save={save}
                />
              )}
            </>
          )}
          {tab === 4 && (
            <form
              className="entry"
              key={version}
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                save({
                  kind: "rules",
                  notice_minutes: Number(data.get("notice")),
                  horizon_days: Number(data.get("horizon")),
                });
              }}
            >
              <strong>Plazos de reserva</strong>
              <label>
                Anticipación mínima para cambios y cancelaciones en minutos
                <input
                  name="notice"
                  type="number"
                  min="0"
                  max="10080"
                  defaultValue={config.rules.notice_minutes}
                  required
                />
              </label>
              <label>
                Días disponibles para reservar
                <input
                  name="horizon"
                  type="number"
                  min="7"
                  max="365"
                  defaultValue={config.rules.horizon_days}
                  required
                />
              </label>
              <button className="primary">Guardar reglas</button>
            </form>
          )}
        </fieldset>
      )}
      <button className="edit" onClick={signOut}>
        Cerrar sesión
      </button>
    </section>
  );
}
function CatalogEditor({
  config,
  save,
  staff,
}: EditorProps & { staff: boolean }) {
  const [id, setId] = useState<string>();
  const rows = staff ? config.staff : config.services;
  const item = rows.find((i) => i.id === id);
  const label = staff ? "profesional" : "servicio";
  const image = item?.photo || "salon";
  const remote = image.startsWith("https://");
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const fields = Object.fromEntries(form.entries());
    const price = form.get("price");
    save({
      ...fields,
      kind: staff ? "staff" : "service",
      id,
      photo: fields.url || fields.photo,
      active: form.has("active"),
      price: price === "" ? null : price,
    });
  }
  if (id === undefined)
    return (
      <>
        <button className="primary mt-4" onClick={() => setId("")}>
          Agregar {label}
        </button>
        {rows.map((row) => (
          <article key={row.id} className="entry">
            <div className="flex gap-3 items-center">
              <img
                className="w-14 h-14 rounded-xl object-cover"
                alt=""
                src={photo(row.photo || "salon")}
              />
              <div>
                <strong>{row.name}</strong>
                <p>
                  {"specialty" in row
                    ? row.specialty
                    : row.duration + " min · " + money(row.price)}
                </p>
              </div>
            </div>
            <div className="tools">
              <button
                onClick={() => {
                  setId(row.id);
                  window.scrollTo({ top: 0 });
                }}
              >
                Editar
              </button>
              <span>{row.active ? "Activo" : "Inactivo"}</span>
            </div>
          </article>
        ))}
      </>
    );
  return (
    <form className="entry" onSubmit={submit}>
      <strong>
        {item ? "Editar" : "Agregar"} {label}
      </strong>
      <label>
        Nombre
        <input
          required
          name="name"
          maxLength={staff ? 55 : 65}
          defaultValue={item?.name}
        />
      </label>
      {staff ? (
        <label>
          Especialidad
          <input
            name="specialty"
            required
            maxLength={100}
            defaultValue={item && "specialty" in item ? item.specialty : ""}
          />
        </label>
      ) : (
        <>
          <label>
            Descripción
            <input
              name="detail"
              required
              maxLength={160}
              defaultValue={item && "detail" in item ? item.detail : ""}
            />
          </label>
          <div className="pair">
            <label>
              Duración en min
              <input
                name="duration"
                type="number"
                min="1"
                max="840"
                defaultValue={item && "duration" in item ? item.duration : 45}
                required
              />
            </label>
            <label>
              Precio en S/
              <input
                name="price"
                type="number"
                placeholder="Por definir"
                min="0"
                max="9999999.99"
                step="0.01"
                defaultValue={item && "price" in item ? (item.price ?? "") : ""}
              />
            </label>
          </div>
        </>
      )}
      <label>
        Imagen del salón
        <select name="photo" defaultValue={remote ? "salon" : image}>
          {[
            "salon",
            "p1",
            "p2",
            "p3",
            "p4",
            "corte",
            "peinado",
            "alisado",
            "color",
            "manicure",
            "pedicure",
            "tratamiento",
            "portada",
          ].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label>
        O usa una foto pública HTTPS
        <input
          type="url"
          name="url"
          pattern="https://.+"
          placeholder="https://…"
          maxLength={450}
          defaultValue={remote ? image : ""}
        />
      </label>
      <label>
        <input
          name="active"
          type="checkbox"
          defaultChecked={item?.active ?? true}
        />{" "}
        Activo
      </label>
      <button className="primary">Guardar {label}</button>
      <button type="button" className="edit" onClick={() => setId(undefined)}>
        Volver sin guardar
      </button>
    </form>
  );
}
function Schedule({ id, config, save }: EditorProps & { id: string }) {
  const shifts = config.shifts.filter((s) => s.staff_id === id);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    save({
      kind: "week",
      staff: id,
      days: shifts.map(({ weekday: w }) => ({
        weekday: w,
        enabled: data.has("on" + w),
        opens: minutes(data.get("open" + w)),
        closes: minutes(data.get("close" + w)),
        pause_start: minutes(data.get("start" + w)),
        pause_end: minutes(data.get("end" + w)),
      })),
    });
  }
  return (
    <>
      <p className="muted">Hora de Lima · Atención de 8 a. m. a 10 p. m.</p>
      <details className="entry">
        <summary>Ausencias y vacaciones</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save({
              kind: "block",
              staff: id,
              ...Object.fromEntries(new FormData(e.currentTarget)),
            });
          }}
        >
          <label>
            Inicio
            <input name="starts" type="datetime-local" required />
          </label>
          <label>
            Fin
            <input name="ends" type="datetime-local" required />
          </label>
          <label>
            Motivo privado
            <input name="reason" maxLength={130} required />
          </label>
          <button className="primary">Bloquear fechas</button>
        </form>
        {config.blocks
          .filter((b) => b.staff_id === id)
          .map((b) => (
            <div key={b.id} className="entry">
              <strong>{b.reason}</strong>
              <p>
                {stamp(b.starts)} – {stamp(b.ends)}
              </p>
              <button
                className="edit"
                onClick={() => {
                  if (window.confirm("¿Volver a ofrecer este horario?"))
                    save({ kind: "unblock", staff: id, id: b.id });
                }}
              >
                Retirar bloqueo
              </button>
            </div>
          ))}
      </details>
      <form onSubmit={submit}>
        {shifts.map(({ weekday: w, ...s }) => (
          <fieldset key={w} className="entry">
            <label>
              <input
                type="checkbox"
                name={"on" + w}
                defaultChecked={s.enabled}
              />{" "}
              {days[w - 1]}
            </label>
            <div className="pair">
              <label>
                Apertura
                <input
                  type="time"
                  min="08:00"
                  max="22:00"
                  name={"open" + w}
                  required
                  defaultValue={hhmm(s.opens)}
                />
              </label>
              <label>
                Cierre
                <input
                  type="time"
                  min="08:00"
                  max="22:00"
                  name={"close" + w}
                  required
                  defaultValue={hhmm(s.closes)}
                />
              </label>
              <label>
                Descanso
                <input
                  type="time"
                  name={"start" + w}
                  defaultValue={hhmm(s.pause_start)}
                />
              </label>
              <label>
                Regreso
                <input
                  type="time"
                  name={"end" + w}
                  defaultValue={hhmm(s.pause_end)}
                />
              </label>
            </div>
          </fieldset>
        ))}
        <button className="primary">Guardar horarios</button>
      </form>
    </>
  );
}
