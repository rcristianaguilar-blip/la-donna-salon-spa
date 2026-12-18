import { Check, Pencil, Trash2, UserRound, Smartphone } from "lucide-react";
import { useState, type FormEvent } from "react";
import { clock, displayDate, type Client, type Appointment, validateClient } from "../lib/agenda";
import { professionals, services, photo } from "../data/salon";
import { isVolatile } from "../lib/repository";

interface TicketProps {
  booking: Appointment; client?: Client; edit: () => void;
}
export function ClientForm({value, change, next}: {value: Client; change:(value:Client)=>void; next:()=>void}) {
  const [submitted,setSubmitted] = useState(false);
  const errors = validateClient(value);
  function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitted(true);
    if(errors.name || errors.phone) {
      e.currentTarget.querySelector<HTMLInputElement>(errors.name ? "#name" : "#phone")?.focus();
      return;
    }
    change({name:value.name.trim().replace(/\s+/g," "),phone:value.phone.trim()});
    next();
  }
  return <form id="client" onSubmit={submit} noValidate>
    <h1 className="step-title">Tus datos</h1>
    <p className="muted">Puedes usar datos ficticios para probar la reserva.</p>
    <label className="form-label" htmlFor="name">Nombre y apellido</label>
    <div className="field"><UserRound size={19}/>
      <input id="name" autoComplete="off" maxLength={80} placeholder="Tu nombre" required
        aria-invalid={submitted && !!errors.name} aria-describedby="name-error"
        value={value.name} onChange={e=>change({...value,name:e.target.value})} />
    </div>
    <p className="error" id="name-error" role="alert">{submitted && errors.name}</p>
    <label className="form-label" htmlFor="phone">Número de celular</label>
    <div className="field"><Smartphone size={19}/>
      <input id="phone" type="tel" inputMode="tel" autoComplete="off" maxLength={18} placeholder="9XX XXX XXX" required
        aria-invalid={submitted && !!errors.phone} aria-describedby="phone-error"
        value={value.phone} onChange={e=>change({...value,phone:e.target.value})} />
    </div>
    <p className="error" id="phone-error" role="alert">{submitted && errors.phone}</p>
    <p className="text-sm text-neutral-400 mt-6">Usaremos estos datos solo para mostrarte el resumen. No se enviará ningún mensaje.</p>
  </form>;
}

export function Ticket({booking:b, client, edit}:TicketProps) {
  const person = professionals.find(p=>p.id===b.staffId);
  const service = services.find(s=>s.id===b.serviceId);
  return <article className="ticket">
    <div className="ticket-image">
      <img src={photo(b.staffId)} alt="" />
      <div className="ticket-body">
        <span>Tu profesional</span><strong>{person?.name}</strong>
        <div className="big-time">{clock(b.time,false)} <small>{b.time<720?"a. m.":"p. m."}</small></div>
      </div>
    </div>
    <dl className="rows">
      <div><dt>Fecha</dt><dd className="first-letter:uppercase">{displayDate(b.date,{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</dd></div>
      <div><dt>Servicio</dt><dd>{service?.name} · {b.duration} min</dd></div>
      <div><dt>Finaliza</dt><dd>{clock(b.time+b.duration)}</dd></div>
      {client && <><div><dt>A nombre de</dt><dd>{client.name}</dd></div>
        <div><dt>Celular</dt><dd>{client.phone}</dd></div></>}
    </dl>
    <button className="edit" onClick={edit}><Pencil size={15}/>Modificar reserva</button>
  </article>;
}

export function Receipt({booking,client,edit}:TicketProps) {
  return <div className="receipt">
    <div className="success"><Check size={38} strokeWidth={2} /></div>
    <h1 className="step-title">¡Listo, {client?.name.split(" ")[0]}!</h1>
    <p className="mb-5 text-neutral-300">Reserva demostrativa confirmada.<br/>No se ha agendado una cita real.</p>
    <Ticket booking={booking} edit={edit} />
  </div>;
}

export function Reservations({bookings, edit, remove}:{
  bookings:Appointment[]; edit:(a:Appointment)=>void; remove:(a:Appointment)=>void;
}) {
  const [deleting, setDeleting] = useState("");
  return <>
    <h1 className="step-title">Mis reservas</h1>
    <p className="muted mb-5">Reservas demostrativas {isVolatile() ? "de esta sesión." : "guardadas en este navegador."}</p>
    {!bookings.length && <p className="empty">Aún no tienes reservas pendientes.</p>}
    {bookings.map(b=><div key={b.id} className="mb-6">
      <Ticket booking={b} edit={()=>edit(b)} />
      {deleting!==b.id ?
        <button className="edit text-neutral-400" onClick={()=>setDeleting(b.id)}><Trash2 size={15}/>Eliminar reserva</button> :
        <div className="text-center mt-3"><p>¿Quieres liberar este horario?</p>
        <div className="flex justify-center gap-6"><button className="underline py-3" onClick={()=>setDeleting("")}>Conservar</button>
        <button className="font-semibold py-3" onClick={()=>{remove(b);setDeleting("");}}>Sí, eliminar</button></div></div>}
    </div>)}
  </>;
}
