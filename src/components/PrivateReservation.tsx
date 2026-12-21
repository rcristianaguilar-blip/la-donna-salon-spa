import { useEffect, useState } from "react";
import { Copy, Check } from "lucide-react";
import {
  privateURL,
  parseLink,
  readGuest,
  cancelGuest,
  explain,
  type Booking,
} from "../lib/repository";
import { Ticket } from "./Ticket";
import { useCatalog } from "./Catalog";

export function PrivateLink({ token }: { token: string }) {
  const url = privateURL(token);
  const [copied, setCopied] = useState(false);
  const [show, setShow] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setShow(true);
    }
  }
  return (
    <section className="my-4 text-center">
      <button type="button" className="primary" onClick={copy}>
        {copied ? <Check size={18} /> : <Copy size={18} />}
        {copied ? "Enlace copiado" : "Copiar enlace privado"}
      </button>
      <p className="text-sm text-neutral-300 mt-3" role="status">
        {copied
          ? "Guárdalo en tus notas. "
          : "Guarda este enlace antes de salir. "}
        Quien lo tenga podrá ver y gestionar tu cita. Vence 7 días después de la
        cita.
      </p>
      {show ? (
        <label className="form-label">
          Selecciona y copia tu enlace
          <div className="field mt-2">
            <input
              readOnly
              autoComplete="off"
              spellCheck={false}
              aria-label="Enlace privado"
              value={url}
              onClick={(e) => e.currentTarget.select()}
              onFocus={(e) => e.currentTarget.select()}
            />
          </div>
        </label>
      ) : (
        <button className="edit" onClick={() => setShow(true)}>
          Ver enlace
        </button>
      )}
    </section>
  );
}
export function PrivateReservation({
  token,
  open,
  edit,
  admin,
}: {
  token: string;
  open: (value: string) => void;
  edit: (b: Booking) => void;
  admin: () => void;
}) {
  const [url, setUrl] = useState("");
  const [booking, setBooking] = useState<Booking>();
  const [error, setError] = useState("");
  const [refresh, reload] = useState(0);
  const [saving, setSaving] = useState(false);
  const { rules } = useCatalog();
  useEffect(() => {
    if (!token || saving) return;
    let current = true,
      sequence = 0;
    async function read() {
      const n = ++sequence;
      try {
        const result = await readGuest(token);
        if (current && n === sequence) {
          setBooking(result);
          setError("");
        }
      } catch (err) {
        if (current && n === sequence) {
          setBooking(undefined);
          setError(explain(err));
        }
      }
    }
    read();
    const timer = setInterval(() => {
      if (!document.hidden) read();
    }, 30000);
    window.addEventListener("focus", read);
    return () => {
      current = false;
      clearInterval(timer);
      window.removeEventListener("focus", read);
    };
  }, [token, refresh, saving]);
  const [notice, setNotice] = useState("");
  async function cancel() {
    if (
      !booking ||
      saving ||
      !window.confirm(
        "¿Cancelar tu cita de " +
          booking.serviceName +
          "? Se liberará el horario.",
      )
    )
      return;
    setSaving(true);
    setNotice("");
    try {
      setBooking(await cancelGuest(token, booking.revision));
      setError("");
    } catch (err) {
      setNotice(explain(err));
    } finally {
      setSaving(false);
    }
  }
  const live =
    booking &&
    (booking.status === "pendiente" || booking.status === "confirmada");
  const allowed =
    live &&
    Date.parse(booking.starts) > Date.now() + rules.notice_minutes * 60000;
  return (
    <>
      <h1 className="step-title">{token ? "Tu reserva" : "Mis reservas"}</h1>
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
      {!token ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const key = parseLink(url);
            if (!key) {
              setError("Pega el enlace privado completo de tu reserva.");
              return;
            }
            open(key);
          }}
        >
          <p className="muted">
            Abre el enlace privado que guardaste al reservar o pégalo aquí para
            consultar tu cita.
          </p>
          <label className="form-label">
            Enlace privado
            <div className="field mt-2">
              <input
                type="text"
                inputMode="url"
                placeholder="https://…"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                maxLength={320}
                required
                value={url}
                onChange={(e) => setUrl(e.currentTarget.value)}
              />
            </div>
          </label>
          <button className="primary mt-5">Consultar reserva</button>
        </form>
      ) : (
        <>
          {!booking && !error && (
            <p role="status" className="muted">
              Consultando tu reserva…
            </p>
          )}
          {booking && (
            <>
              <Ticket booking={booking} client={booking.client} />
              {allowed && (
                <>
                  <button
                    className="primary mt-4"
                    disabled={saving}
                    onClick={() => edit(booking)}
                  >
                    Reprogramar
                  </button>
                  <button className="edit" disabled={saving} onClick={cancel}>
                    Cancelar cita
                  </button>
                </>
              )}
              {live && !allowed && (
                <p className="muted mt-3">
                  El plazo para cambiar o cancelar tu cita terminó.
                </p>
              )}
              {live && <PrivateLink token={token} />}
            </>
          )}
          <button className="edit" onClick={() => reload((n) => n + 1)}>
            Actualizar
          </button>
          <button className="edit" onClick={() => open("")}>
            Cerrar reserva
          </button>
        </>
      )}
      <button className="edit mt-5" onClick={admin}>
        Administración
      </button>
    </>
  );
}
