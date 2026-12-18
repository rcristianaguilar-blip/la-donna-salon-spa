import { useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, clock, displayDate, slots, type Appointment, type Moment } from "../lib/agenda";
import { hours, type Professional, type Service } from "../data/salon";
import { OpeningHours } from "./Home";

interface Props {
  now: Moment; service: Service; staff: Professional; appointments: Appointment[];
  date: string; time: number | null; editId?: string;
  onDate: (date: string) => void; onTime: (time: number) => void;
}
const periods = [
  { label: "Mañana", from: 0, to: 720 },
  { label: "Tarde", from: 720, to: 1080 },
  { label: "Noche", from: 1080, to: 1440 },
];

export function Calendar({now, service, staff, appointments, date, time, editId, onDate, onTime}: Props) {
  const [base, setBase] = useState(date || now.date);
  const start = base < now.date ? now.date : base;
  const firstX = useRef(0);
  const days = Array.from({length:7}, (_, i)=>addDays(start, i));
  const forDate = (day:string) => slots(hours, staff, day, service.duration, appointments, now, editId);
  const times = date ? forDate(date) : [];
  const month = (day:string) => displayDate(day,{month:"long"});
  const sameMonth = start.slice(0,7) === days[6].slice(0,7);
  function shift(by:number) {
    const d = addDays(start,by);
    setBase(d < now.date ? now.date : d);
    onDate("");
  }
  return <>
    <h1 className="step-title">¿Cuándo vienes?</h1>
    <div className="month flex items-center justify-between">
      <span><CalendarDays size={18} />{month(start)}{!sameMonth && " – "+month(days[6])} {days[6].slice(0,4)}</span>
      <div className="flex gap-1">
        <button className="circle" disabled={start<=now.date} onClick={()=>shift(-7)} aria-label="Semana anterior"><ChevronLeft size={19}/></button>
        <button className="circle" onClick={()=>shift(7)} aria-label="Semana siguiente"><ChevronRight size={19}/></button>
      </div>
    </div>
    <div className="days grid grid-cols-7"
      onTouchStart={e=>{firstX.current=e.touches[0].clientX;}}
      onTouchEnd={e=>{const dx=e.changedTouches[0].clientX-firstX.current; if(Math.abs(dx)>50)shift(dx>0?-7:7);}}>
      {days.map(day => <button key={day} aria-pressed={day===date} aria-label={displayDate(day)}
        disabled={!forDate(day).some(s=>s.available)} onClick={()=>onDate(day)}>
        <small>{day===now.date ? "Hoy" : displayDate(day, {weekday:"short"}).slice(0,3)}</small>
        <strong>{day.slice(-2)}</strong>
      </button>)}
    </div>
    {!date ? <div className="calendar-prompt">
      <p>Elige un día para ver los horarios disponibles.</p>
      <OpeningHours />
    </div> : <div key={date} className="times animate-in">
      {periods.map(period => {
        const group = times.filter(t=>t.time>=period.from && t.time<period.to);
        if (!group.length) return null;
        return <section key={period.label}>
          <h2>{period.label}</h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {group.map(t => <button key={t.time} disabled={!t.available} aria-pressed={time===t.time && t.available}
              aria-label={clock(t.time)} onClick={()=>onTime(t.time)}>{clock(t.time,false)}</button>)}
          </div>
        </section>;
      })}
      <p className="text-sm text-neutral-400 mt-4">Los horarios tachados no están disponibles. Hora de Lima.</p>
    </div>}
  </>;
}
