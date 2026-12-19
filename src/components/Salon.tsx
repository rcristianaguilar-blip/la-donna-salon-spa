import { useEffect, useRef, useState } from "react";
import { CalendarDays, Check, ChevronLeft } from "lucide-react";
import { hours, photo } from "../data/salon";
import {
  clock,
  currentMoment,
  displayDate,
  type Appointment,
  type Client,
} from "../lib/agenda";
import { CatalogContext, example } from "./Catalog";
import { Auth } from "./Auth";
import { Reservations } from "./Reservations";
import { Admin } from "./Admin";
import {
  supabase,
  setupPassword,
  expiredLink,
  rpc,
  getCatalog,
  normalizedPhone,
  mapped,
  explain,
  type Account,
  type Booking,
  type Catalog,
  type RecordRow,
} from "../lib/repository";
import { Header, Home } from "./Home";
import { ServiceList, TeamPicker } from "./Choices";
import { Calendar } from "./Calendar";
import { ClientForm, Receipt, Ticket } from "./Ticket";

type Screen =
  | "home"
  | "service"
  | "team"
  | "calendar"
  | "client"
  | "review"
  | "done"
  | "bookings"
  | "admin";
const progress = {
  home: 0,
  service: 1,
  team: 2,
  calendar: 3,
  client: 4,
  review: 4,
  done: 0,
  bookings: 0,
  admin: 0,
};
const previous: Record<Screen, Screen> = {
  home: "home",
  service: "home",
  team: "service",
  calendar: "team",
  client: "calendar",
  review: "client",
  done: "home",
  bookings: "home",
  admin: "bookings",
};
const blank: Client = { name: "", phone: "" };

export default function Salon() {
  const [screen, setScreen] = useState<Screen>("home");
  const [serviceId, setServiceId] = useState("");
  const [staffId, setStaffId] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState<number | null>(null);
  const [client, setClient] = useState<Client>(blank);
  const [catalog, setCatalog] = useState<Catalog>();
  const [network, setNetwork] = useState(false);
  const [uid, setUid] = useState("");
  const [activation, setActivation] = useState(false);
  const [account, setAccount] = useState<Account>();
  const [manager, setManager] = useState(false);
  const [chosenTime, onValid] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const reload = () => setRefresh((n) => n + 1);
  const [now, setNow] = useState(() => currentMoment(hours.zone));
  const [editing, setEditing] = useState<Booking>();
  const [confirmed, setConfirmed] = useState<Booking>();
  const [search, setSearch] = useState(false);
  const [message, setMessage] = useState("");
  const [sweep, setSweep] = useState("");
  const [saving, setSaving] = useState(false);
  const main = useRef<HTMLElement>(null);
  const busy = useRef(false);
  const live = catalog ?? example;
  const { staff: professionals } = live;
  const services = editing
    ? live.services.map((s) =>
        s.id === editing.serviceId
          ? { ...s, duration: editing.duration, price: editing.price }
          : s,
      )
    : live.services;
  const person =
    professionals.find((p) => p.id === staffId) ?? professionals[0];
  const service = services.find((s) => s.id === serviceId);
  const step = progress[screen];
  const privileged = manager && account?.admin;
  const needAuth = ["bookings", "admin", "client", "review"].includes(screen);
  useEffect(() => {
    const timer = window.setInterval(
      () => setNow(currentMoment(hours.zone)),
      15000,
    );
    if (setupPassword || expiredLink) {
      setScreen("bookings");
      setActivation(setupPassword && !expiredLink);
      if (expiredLink)
        setMessage("El enlace venció o ya se usó. Solicita otro enlace.");
    }
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setUid(session?.user.id ?? "");
      if (event === "PASSWORD_RECOVERY") {
        setActivation(true);
        setScreen("bookings");
      }
      if (event === "SIGNED_OUT") {
        setEditing(undefined);
        setConfirmed(undefined);
        setClient(blank);
        setManager(false);
        setAccount(undefined);
        setActivation(false);
        setScreen("bookings");
      }
      if (event === "INITIAL_SESSION" && setupPassword && !session) {
        setActivation(false);
        setMessage("El enlace no está vigente. Solicita otro enlace.");
      }
    });
    return () => {
      data.subscription.unsubscribe();
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    let active = true;
    getCatalog()
      .then((c) => {
        if (active) {
          setCatalog(c);
          setNetwork(false);
        }
      })
      .catch(() => {
        if (active) setNetwork(true);
      });
    return () => {
      active = false;
    };
  }, [refresh, screen === "home"]);
  useEffect(() => {
    let active = true;
    if (uid && !activation)
      rpc<Account>("account")
        .then((info) => {
          if (!active) return;
          setAccount(info);
          if (info.profile) setClient((c) => (c.name ? c : info.profile!));
        })
        .catch((e) => {
          if (active) setMessage(explain(e));
        });
    return () => {
      active = false;
    };
  }, [uid, activation, refresh]);
  useEffect(() => {
    if (screen !== "home") {
      window.scrollTo({ top: 0, behavior: "instant" });
      main.current?.focus({ preventScroll: true });
    }
  }, [screen]);

  function go(next: Screen) {
    if (next === "calendar") onValid(false);
    setMessage("");
    setScreen(next);
  }
  function reveal(next: Screen, label: string) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      go(next);
      return;
    }
    setSweep(label);
    window.setTimeout(() => go(next), 320);
    window.setTimeout(() => setSweep(""), 890);
  }
  function home(section?: string) {
    setManager(false);
    setEditing(undefined);
    go("home");
    requestAnimationFrame(() => {
      if (section)
        document
          .getElementById(section)
          ?.scrollIntoView({ behavior: "smooth" });
      else window.scrollTo({ top: 0, behavior: "instant" });
    });
  }
  function book(
    id = "",
    professional = professionals[0]?.id ?? "",
    searching = false,
  ) {
    setEditing(undefined);
    setConfirmed(undefined);
    setManager(false);
    setClient(account?.profile ?? blank);
    setServiceId(id);
    setStaffId(professional);
    setDate("");
    setTime(null);
    setSearch(searching);
    go("service");
  }
  function modify(a: Booking, admin = false) {
    setManager(admin);
    setEditing(a);
    setSearch(false);
    setServiceId(a.serviceId);
    setStaffId(a.staffId);
    setDate(a.date);
    setTime(a.time);
    setClient(a.client);
    go("service");
  }
  function back() {
    if (screen === "service" && editing) {
      go(privileged ? "admin" : "bookings");
      setEditing(undefined);
      return;
    }
    if (screen === "review" && privileged) {
      go("calendar");
      return;
    }
    if (previous[screen] === "home") home();
    else go(previous[screen]);
  }
  const candidate: Appointment & Partial<Booking> = {
    id: editing?.id ?? "",
    serviceId,
    staffId: person?.id,
    date,
    time: time ?? 0,
    duration: service?.duration ?? 0,
    price: service?.price ?? null,
  };
  async function confirm() {
    if (busy.current || !service || !person || time === null || !uid) return;
    busy.current = true;
    setSaving(true);
    try {
      const entry = mapped(
        await rpc<RecordRow>("book", {
          id: editing?.id,
          revision: editing?.revision,
          staff: person.id,
          service: serviceId,
          day: date,
          time,
          duration: service.duration,
          price: service.price ?? null,
          name: client.name,
          phone: normalizedPhone(client.phone),
        }),
      );
      setEditing(undefined);
      setConfirmed(entry);
      if (privileged) {
        go("admin");
        setMessage("Se guardó la reprogramación.");
        setManager(false);
        setClient(account?.profile ?? blank);
      } else {
        setAccount((old) => old && { ...old, profile: entry.client });
        reveal("done", "¡Reserva guardada!");
      }
    } catch (e) {
      const err = e as { message: string; code: string };
      if (err.message === "LD_TAKEN" || err.code === "23P01") {
        go("calendar");
        setTime(null);
      }
      if (["LD_INACTIVE", "LD_TERMS"].includes(err.message)) {
        setTime(null);
        setServiceId("");
        go("service");
        reload();
      }
      if (["LD_STALE", "LD_NOTICE", "LD_FORBIDDEN"].includes(err.message)) {
        setEditing(undefined);
        go(privileged ? "admin" : "bookings");
      }
      setMessage(explain(e));
    } finally {
      window.setTimeout(() => {
        busy.current = false;
        setSaving(false);
      }, 450);
    }
  }
  const signOut = async () => {
    const r = await supabase.auth.signOut({ scope: "local" });
    if (r.error) setMessage("Vuelve a intentar cerrar sesión.");
  };
  const gated = needAuth && (!uid || !account || activation);
  return (
    <CatalogContext.Provider value={{ ...live, services }}>
      <div className={screen === "home" ? "landing" : "booking"}>
        <Header
          home={home}
          active={
            screen === "home"
              ? "inicio"
              : screen === "bookings" || screen === "admin"
                ? "agenda"
                : "reservas"
          }
          reservations={() => {
            setEditing(undefined);
            setManager(false);
            setClient(account?.profile ?? blank);
            go("bookings");
          }}
          search={() => book("", professionals[0]?.id, true)}
        />
        {network && (
          <div className="notice text-center" role="alert">
            No se pudo actualizar el catálogo.{" "}
            <button onClick={reload}>Reintentar</button>
          </div>
        )}
        {screen === "home" ? (
          <Home book={book} />
        ) : (
          <main key={screen} ref={main} tabIndex={-1} className="panel">
            <div className="stepbar">
              <button
                onClick={back}
                aria-label={
                  step || screen === "admin" ? "Volver" : "Volver al inicio"
                }
                className="back"
              >
                <ChevronLeft size={20} />
                {step || screen === "admin" ? "Volver" : "Inicio"}
              </button>
              {step > 0 && (
                <>
                  <span className="step-count">Paso {step}/4</span>
                  <div className="progress" aria-hidden>
                    {[1, 2, 3, 4].map((n) => (
                      <span key={n} className={step >= n ? "filled" : ""} />
                    ))}
                  </div>
                </>
              )}
            </div>
            {message && (
              <p role="alert" className="notice">
                {message}
              </p>
            )}
            {gated ? (
              uid && !activation ? (
                message ? (
                  <button className="edit" onClick={reload}>
                    Volver a cargar mi cuenta
                  </button>
                ) : (
                  <p role="status" className="muted">
                    Cargando tu cuenta…
                  </p>
                )
              ) : (
                <Auth
                  key={String(activation)}
                  activate={activation}
                  onReady={() => {
                    setActivation(false);
                    setMessage("");
                  }}
                />
              )
            ) : (
              <>
                {editing && step > 0 && (
                  <p className="text-sm text-neutral-300 mb-3">
                    Editando tu reserva · Se guardará al confirmar.
                  </p>
                )}
                {person &&
                  service &&
                  ["team", "calendar", "client"].includes(screen) && (
                    <div className="selection">
                      <img
                        src={photo(
                          screen === "team"
                            ? service.photo || service.id
                            : person.photo || person.id,
                        )}
                        alt=""
                      />
                      <div className="grow">
                        <small>
                          {screen === "team"
                            ? "Tu servicio"
                            : service.name + " · " + service.duration + " min"}
                        </small>
                        <strong>
                          {screen === "team"
                            ? service.name + " · " + service.duration + " min"
                            : person.name}
                        </strong>
                        {screen === "client" && (
                          <small>
                            {displayDate(date)} · {clock(time!)}
                          </small>
                        )}
                      </div>
                      <button
                        onClick={() =>
                          go(
                            screen === "team"
                              ? "service"
                              : screen === "client"
                                ? "calendar"
                                : "team",
                          )
                        }
                      >
                        Cambiar
                      </button>
                    </div>
                  )}
                {screen === "service" && (
                  <>
                    <h1 className="step-title">Elige tu servicio</h1>
                    <ServiceList
                      selected={serviceId}
                      searching={search}
                      select={(id) => {
                        if (serviceId !== id) setTime(null);
                        setServiceId(id);
                      }}
                    />
                  </>
                )}
                {screen === "team" && person && (
                  <TeamPicker
                    staff={person}
                    select={(id) => {
                      if (staffId !== id) setTime(null);
                      setStaffId(id);
                    }}
                  />
                )}
                {screen === "calendar" && person && service && (
                  <Calendar
                    now={now}
                    staff={person}
                    service={service}
                    onValid={onValid}
                    editId={editing?.id}
                    date={date}
                    time={time}
                    onTime={setTime}
                    onDate={(d) => {
                      setDate(d);
                      setTime(null);
                      setMessage("");
                    }}
                  />
                )}
                {screen === "client" && (
                  <ClientForm
                    value={client}
                    change={setClient}
                    next={() => go("review")}
                  />
                )}
                {screen === "review" && (
                  <>
                    <h1 className="step-title">Revisa tu cita</h1>
                    <Ticket
                      booking={candidate}
                      client={client}
                      edit={() => go("service")}
                    />
                    {!privileged && (
                      <button className="edit" onClick={() => go("client")}>
                        Editar mis datos
                      </button>
                    )}
                  </>
                )}
                {screen === "done" && confirmed && (
                  <Receipt
                    booking={confirmed}
                    client={client}
                    edit={() => modify(confirmed)}
                  />
                )}
                {screen === "bookings" && account && (
                  <>
                    <h1 className="step-title">Mis reservas</h1>
                    {account.admin && (
                      <button
                        className="primary mb-4"
                        onClick={() => go("admin")}
                      >
                        Administración
                      </button>
                    )}
                    <button className="edit" onClick={signOut}>
                      Cerrar sesión
                    </button>
                    <Reservations edit={(a) => modify(a)} />
                  </>
                )}
                {screen === "admin" && account?.admin && (
                  <Admin
                    edit={(a) => modify(a, true)}
                    reload={reload}
                    signOut={signOut}
                  />
                )}
                {screen === "service" && catalog && !person && (
                  <p className="notice">No hay profesionales disponibles.</p>
                )}
                <div className="bar">
                  <div className="actions">
                    {screen === "service" && (
                      <button
                        className="primary"
                        disabled={!catalog || network || !service || !person}
                        onClick={() => go("team")}
                      >
                        Continuar{service && " · " + service.duration + " min"}
                      </button>
                    )}
                    {screen === "team" && person && (
                      <button
                        className="primary"
                        onClick={() => reveal("calendar", person.name)}
                      >
                        Continuar con {person.name}
                      </button>
                    )}
                    {screen === "calendar" && (
                      <>
                        {chosenTime && (
                          <p aria-live="polite">
                            {displayDate(date)} · {clock(time!)}
                          </p>
                        )}
                        <button
                          className="primary"
                          disabled={!chosenTime}
                          onClick={() => go(privileged ? "review" : "client")}
                        >
                          Continuar
                        </button>
                      </>
                    )}
                    {screen === "client" && (
                      <button className="primary" type="submit" form="client">
                        Revisar mi cita
                      </button>
                    )}
                    {screen === "review" && (
                      <>
                        <p>
                          {privileged
                            ? "Se actualizará la reserva de tu cliente."
                            : "El salón confirmará tu solicitud."}
                        </p>
                        <button
                          className="primary"
                          onClick={confirm}
                          disabled={saving}
                        >
                          <Check size={20} />
                          {saving
                            ? "Confirmando…"
                            : editing
                              ? "Confirmar cambios"
                              : "Confirmar cita"}
                        </button>
                      </>
                    )}
                    {(screen === "bookings" || screen === "done") && (
                      <button className="primary" onClick={() => book()}>
                        <CalendarDays size={20} />
                        {screen === "done"
                          ? "Realizar otra reserva"
                          : "Reservar cita"}
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </main>
        )}
        {sweep && (
          <div aria-hidden className="sweep">
            <span>{sweep}</span>
          </div>
        )}
      </div>
    </CatalogContext.Provider>
  );
}
