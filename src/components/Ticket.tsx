import { Check, Pencil, UserRound, Smartphone } from "lucide-react";
import { useState, type ReactNode, type FormEvent } from "react";
import {
  clock,
  displayDate,
  type Client,
  type Appointment,
  validateClient,
} from "../lib/agenda";
import { photo } from "../data/salon";
import { useCatalog } from "./Catalog";
import { money, type Booking } from "../lib/repository";

interface TicketProps {
  booking: Appointment & Partial<Booking>;
  client?: Client;
  edit?: () => void;
}
export function ClientForm({
  value,
  change,
  next,
}: {
  value: Client;
  change: (value: Client) => void;
  next: () => void;
}) {
  const [submitted, setSubmitted] = useState(false);
  const errors = validateClient(value);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitted(true);
    if (errors.name || errors.phone) {
      e.currentTarget
        .querySelector<HTMLInputElement>(errors.name ? "#name" : "#phone")
        ?.focus();
      return;
    }
    change({
      name: value.name.trim().replace(/\s+/g, " "),
      phone: value.phone.trim(),
    });
    next();
  }
  return (
    <form id="client" onSubmit={submit} noValidate>
      <h1 className="step-title">Tus datos</h1>
      <p className="muted">
        Ingresa los datos de la persona que asistirá a la cita.
      </p>
      <label className="form-label" htmlFor="name">
        Nombre y apellido
      </label>
      <div className="field">
        <UserRound size={19} />
        <input
          id="name"
          autoComplete="off"
          maxLength={80}
          placeholder="Tu nombre"
          required
          aria-invalid={submitted && !!errors.name}
          aria-describedby="name-error"
          value={value.name}
          onChange={(e) => change({ ...value, name: e.target.value })}
        />
      </div>
      <p className="error" id="name-error" role="alert">
        {submitted && errors.name}
      </p>
      <label className="form-label" htmlFor="phone">
        Número de celular
      </label>
      <div className="field">
        <Smartphone size={19} />
        <input
          id="phone"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          maxLength={18}
          placeholder="9XX XXX XXX"
          required
          aria-invalid={submitted && !!errors.phone}
          aria-describedby="phone-error"
          value={value.phone}
          onChange={(e) => change({ ...value, phone: e.target.value })}
        />
      </div>
      <p className="error" id="phone-error" role="alert">
        {submitted && errors.phone}
      </p>
      <p className="text-sm text-neutral-400 mt-6">
        Tus datos se guardarán en la agenda privada del salón para gestionar tu
        cita.
      </p>
    </form>
  );
}

export function Ticket({ booking: b, client, edit }: TicketProps) {
  const { services, staff: professionals } = useCatalog();
  const person = professionals.find((p) => p.id === b.staffId);
  const service = services.find((s) => s.id === b.serviceId);
  return (
    <article className="ticket">
      <div className="ticket-image">
        <img src={photo(person?.photo || "salon")} alt="" />
        <div className="ticket-body">
          <span>Tu profesional</span>
          <strong>{b.staffName || person?.name}</strong>
          <div className="big-time">
            {clock(b.time, false)}{" "}
            <small>{b.time < 720 ? "a. m." : "p. m."}</small>
          </div>
        </div>
      </div>
      <dl className="rows">
        <div>
          <dt>Fecha</dt>
          <dd className="first-letter:uppercase">
            {displayDate(b.date, {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </dd>
        </div>
        <div>
          <dt>Servicio</dt>
          <dd>
            {b.serviceName || service?.name} · {b.duration} min
          </dd>
        </div>
        {b.price != null && (
          <div>
            <dt>Precio</dt>
            <dd>{money(b.price)}</dd>
          </div>
        )}
        {b.status && (
          <div>
            <dt>Estado</dt>
            <dd className="capitalize">{b.status}</dd>
          </div>
        )}
        <div>
          <dt>Finaliza</dt>
          <dd>{clock(b.time + b.duration)}</dd>
        </div>
        {client && (
          <>
            <div>
              <dt>A nombre de</dt>
              <dd>{client.name}</dd>
            </div>
            <div>
              <dt>Celular</dt>
              <dd>{client.phone}</dd>
            </div>
          </>
        )}
      </dl>
      {edit && (
        <button className="edit" onClick={edit}>
          <Pencil size={15} />
          Modificar reserva
        </button>
      )}
    </article>
  );
}

export function Receipt({
  booking,
  client,
  edit,
  link,
}: TicketProps & { link?: ReactNode }) {
  return (
    <div className="receipt">
      <div className="success">
        <Check size={38} strokeWidth={2} />
      </div>
      <h1 className="step-title">¡Listo, {client?.name.split(" ")[0]}!</h1>
      <p className="mb-5 text-neutral-300">
        {booking.status === "confirmada"
          ? "Tu cita está confirmada."
          : "Tu solicitud está pendiente de confirmación."}
      </p>
      {link}
      <Ticket booking={booking} edit={edit} />
    </div>
  );
}
