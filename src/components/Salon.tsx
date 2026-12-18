import { useEffect, useRef, useState } from "react";
import { CalendarDays, Check, ChevronLeft } from "lucide-react";
import { hours, photo, professionals, services } from "../data/salon";
import { clock, currentMoment, displayDate, slots, type Appointment, type Client } from "../lib/agenda";
import { schedule } from "../lib/repository";
import { Header, Home } from "./Home";
import { ServiceList, TeamPicker } from "./Choices";
import { Calendar } from "./Calendar";
import { ClientForm, Receipt, Reservations, Ticket } from "./Ticket";

type Screen = "home" | "service" | "team" | "calendar" | "client" | "review" | "done" | "bookings";
const progress = { home:0, service:1, team:2, calendar:3, client:4, review:4, done:0, bookings:0 };
const previous:Record<Screen,Screen> = { home:"home", service:"home", team:"service", calendar:"team",
  client:"calendar", review:"client", done:"home", bookings:"home" };
const blank: Client = { name:"", phone:"" };

export default function Salon() {
  const [screen, setScreen] = useState<Screen>("home");
  const [serviceId, setServiceId] = useState("");
  const [staffId, setStaffId] = useState(professionals[0].id);
  const [date, setDate] = useState("");
  const [time, setTime] = useState<number|null>(null);
  const [client, setClient] = useState<Client>(blank);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [now, setNow] = useState(()=>currentMoment(hours.zone));
  const [editing, setEditing] = useState<Appointment>();
  const [confirmed, setConfirmed] = useState<Appointment>();
  const [search, setSearch] = useState(false);
  const [message, setMessage] = useState("");
  const [sweep, setSweep] = useState("");
  const [saving, setSaving] = useState(false);
  const main = useRef<HTMLElement>(null);
  const busy = useRef(false);
  const person = professionals.find(p=>p.id===staffId)!;
  const service = services.find(s=>s.id===serviceId);
  const step = progress[screen];

  useEffect(()=>{
    const read = () => { setAppointments(schedule.list()); setNow(currentMoment(hours.zone)); };
    read();
    const off = schedule.subscribe(read);
    const timer = window.setInterval(()=>setNow(currentMoment(hours.zone)),15000);
    window.addEventListener("focus",read);
    return ()=>{off(); clearInterval(timer); window.removeEventListener("focus",read);};
  },[]);

  useEffect(()=>{
    if (screen !== "home") {
      window.scrollTo({top:0,behavior:"instant"});
      main.current?.focus({preventScroll:true});
    }
  },[screen]);

  function go(next:Screen) { setMessage("");setScreen(next); }
  function reveal(next:Screen,label:string) {
    if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){go(next);return;}
    setSweep(label);
    window.setTimeout(()=>go(next),320);
    window.setTimeout(()=>setSweep(""),890);
  }
  function home(section?:string) {
    go("home");
    requestAnimationFrame(()=>{
      if(section) document.getElementById(section)?.scrollIntoView({behavior:"smooth"});
      else window.scrollTo({top:0,behavior:"instant"});
    });
  }
  function book(id="",professional=professionals[0].id,searching=false) {
    setEditing(undefined);setConfirmed(undefined);setClient(blank);setServiceId(id);setStaffId(professional);
    setDate("");setTime(null);setSearch(searching);go("service");
  }
  function modify(a:Appointment) {
    setEditing(a);setSearch(false);setServiceId(a.serviceId);setStaffId(a.staffId);
    setDate(a.date);setTime(a.time);
    if(a.id!==confirmed?.id) setClient(blank);
    go("service");
  }
  function back(){
    if(screen==="service" && editing){go("bookings");return;}
    if(previous[screen]==="home")home();else go(previous[screen]);
  }
  const candidate:Appointment = { id:editing?.id ?? "", serviceId, staffId, date, time:time??0, duration:service?.duration??0 };
  const validTime = (all:Appointment[],when:typeof now) => !!service && !!date && time!==null &&
    slots(hours, person, date, service.duration, all, when, editing?.id).some(t=>t.time===time && t.available);

  async function confirm() {
    if (busy.current || !service || time===null) return;
    busy.current = true;
    setSaving(true);
    const entry = { ...candidate, id: editing?.id || crypto.randomUUID?.() ||
      Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-") };
    try{
      const next = await schedule.change(current=>{
        if(editing && !current.some(a=>a.id===editing.id)) throw new Error("missing");
        if(!validTime(current,currentMoment(hours.zone))) throw new Error("taken");
        return [...current.filter(a=>a.id!==entry.id),entry];
      });
      setConfirmed(entry);setAppointments(next);setEditing(undefined);
      reveal("done","¡Cita confirmada!");
    }catch(error){
      setAppointments(schedule.list());setNow(currentMoment(hours.zone));setTime(null);
      if(error instanceof Error && error.message==="missing")setEditing(undefined);
      go("calendar");setMessage("El horario cambió. Revisa la disponibilidad y vuelve a elegir.");
    }finally{
      setTimeout(()=>{busy.current=false;setSaving(false);},450);
    }
  }
  const upcoming = appointments.filter(a=>
    services.some(s=>s.id===a.serviceId) && professionals.some(p=>p.id===a.staffId) &&
    (a.date>now.date || (a.date===now.date && a.time>=now.time)))
    .sort((a,b)=>a.date.localeCompare(b.date)||a.time-b.time);
  const chosenTime = validTime(appointments,now);
  return <div className={screen==="home"?"landing":"booking"}>
    <Header home={home} active={screen==="home"?"inicio":screen==="bookings"?"agenda":"reservas"}
      reservations={()=>go("bookings")} search={()=>book("",professionals[0].id,true)} />
    {screen==="home" ? <Home book={book}/> :
    <main key={screen} ref={main} tabIndex={-1} className="panel">
      <div className="stepbar">
        <button onClick={back} aria-label={step?"Volver":"Volver al inicio"} className="back"><ChevronLeft size={20} />{step?"Volver":"Inicio"}</button>
        {step>0 && <><span className="step-count">Paso {step}/4</span>
          <div className="progress" aria-hidden>{[1,2,3,4].map(n=><span key={n} className={step>=n?"filled":""}/>)}</div></>}
      </div>
      {message && <p role="alert" className="notice">{message}</p>}
      {editing && step>0 && <p className="text-sm text-neutral-300 mb-3">Editando tu reserva · Se guardará al confirmar.</p>}
      {service && ["team","calendar","client"].includes(screen) &&
        <div className="selection">
          <img src={photo(screen==="team"?service.id:person.id)} alt="" />
          <div className="grow">
            <small>{screen==="team"?"Tu servicio":service.name+" · "+service.duration+" min"}</small>
            <strong>{screen==="team"?service.name+" · "+service.duration+" min":person.name}</strong>
            {screen==="client" && <small>{displayDate(date)} · {clock(time!)}</small>}
          </div>
          <button onClick={()=>go(screen==="team"?"service":screen==="client"?"calendar":"team")}>Cambiar</button>
        </div>}
      {screen==="service" && <>
        <h1 className="step-title">Elige tu servicio</h1>
        <ServiceList selected={serviceId} searching={search} select={id=>{if(serviceId!==id)setTime(null);setServiceId(id);}}/>
      </>}
      {screen==="team" && <TeamPicker staff={person} select={id=>{if(staffId!==id)setTime(null);setStaffId(id);}}/>}
      {screen==="calendar" && service && <Calendar now={now} staff={person} service={service} appointments={appointments}
        editId={editing?.id} date={date} time={time} onTime={setTime} onDate={d=>{setDate(d);setTime(null);setMessage("");}} />}
      {screen==="client" && <ClientForm value={client} change={setClient} next={()=>go("review")}/>}
      {screen==="review" && <>
        <h1 className="step-title">Revisa tu cita</h1>
        <Ticket booking={candidate} client={client} edit={()=>go("service")}/>
        <button className="edit" onClick={()=>go("client")}>Editar mis datos</button>
      </>}
      {screen==="done" && confirmed && <Receipt booking={confirmed} client={client} edit={()=>modify(confirmed)}/>}
      {screen==="bookings" && <Reservations bookings={upcoming} edit={modify}
        remove={async a=>{setAppointments(await schedule.change(current=>current.filter(b=>b.id!==a.id)));}} />}
      <div className="bar">
        <div className="actions">
          {screen==="service" && <button className="primary" disabled={!service} onClick={()=>go("team")}>Continuar{service && " · "+service.duration+" min"}</button>}
          {screen==="team" && <button className="primary" onClick={()=>reveal("calendar",person.name)}>Continuar con {person.name}</button>}
          {screen==="calendar" && <>
            {chosenTime && <p aria-live="polite">{displayDate(date)} · {clock(time!)}</p>}
            <button className="primary" disabled={!chosenTime} onClick={()=>go("client")}>Continuar</button>
          </>}
          {screen==="client" && <button className="primary" type="submit" form="client">Revisar mi cita</button>}
          {screen==="review" && <>
            <p>Reserva demostrativa · No se agendará una cita real.</p>
            <button className="primary" onClick={confirm} disabled={saving}><Check size={20}/>{saving?"Confirmando…":editing?"Confirmar cambios":"Confirmar cita"}</button>
          </>}
          {(screen==="bookings"||screen==="done") && <button className="primary" onClick={()=>book()}><CalendarDays size={20}/>{screen==="done"?"Realizar otra reserva":"Reservar cita"}</button>}
        </div>
      </div>
    </main>}
    {sweep && <div aria-hidden className="sweep"><span>{sweep}</span></div>}
  </div>;
}
