import { useRef } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Search,
} from "lucide-react";
import { clock } from "../lib/agenda";
import { useCatalog } from "./Catalog";
import { hours, media, photo } from "../data/salon";

type Navigation = {
  home: (section?: string) => void;
  reservations: () => void;
  search: () => void;
  active: "inicio" | "reservas" | "agenda";
};

export function Header({ home, reservations, search, active }: Navigation) {
  return (
    <header className="top">
      <div className="wrap flex items-center justify-between">
        <button
          className="logo"
          onClick={() => home()}
          aria-label="La Donna Salón & Spa, inicio"
        >
          <img src={media("logo.svg")} alt="La Donna Salón & Spa" />
        </button>
        <nav className="flex items-center" aria-label="Navegación principal">
          <button
            className="navlink"
            aria-current={active === "inicio" ? "page" : undefined}
            onClick={() => home()}
          >
            Inicio
          </button>
          <button
            className="navlink hidden md:block"
            onClick={() => home("servicios")}
          >
            Servicios
          </button>
          <button
            className="navlink hidden md:block"
            onClick={() => home("equipo")}
          >
            Profesionales
          </button>
          <button
            className="navlink"
            aria-current={active !== "inicio" ? "page" : undefined}
            onClick={reservations}
          >
            <span className="hidden md:inline">Mis reservas</span>
            <span className="md:hidden">Reservas</span>
          </button>
          <button
            onClick={search}
            aria-label="Buscar un servicio"
            className="search-button"
          >
            <Search size={21} strokeWidth={1.65} />
          </button>
        </nav>
      </div>
    </header>
  );
}

export function OpeningHours() {
  return (
    <span className="opening flex items-center gap-2.5">
      <Clock3 size={17} strokeWidth={1.6} aria-hidden />
      {clock(hours.open)} a {clock(hours.close)}
    </span>
  );
}

interface Props {
  book: (serviceId?: string, staffId?: string) => void;
}

export function Home({ book }: Props) {
  const { services, staff: professionals } = useCatalog();
  const track = useRef<HTMLDivElement>(null);
  function move(dir: number) {
    const el = track.current;
    if (!el || !el.children.length) return;
    const gap = parseFloat(getComputedStyle(el).columnGap);
    const shift = el.children[0].getBoundingClientRect().width + gap;
    const limit = el.scrollWidth - el.clientWidth;
    const wrap = dir > 0 ? el.scrollLeft >= limit - 2 : el.scrollLeft <= 2;
    el.scrollTo({
      left: wrap ? (dir > 0 ? 0 : limit) : el.scrollLeft + dir * shift,
    });
  }
  return (
    <main>
      <section className="hero">
        <img
          className="cover"
          src={photo("portada")}
          alt=""
          fetchPriority="high"
        />
        <div className="wrap hero-inner">
          <div className="intro">
            <div className="kicker">Bienvenida a</div>
            <h1>
              La Donna<em>Salón &amp; Spa</em>
            </h1>
            <button className="primary reserve" onClick={() => book()}>
              <CalendarDays size={21} strokeWidth={1.8} />
              Reservar cita
            </button>
            <OpeningHours />
          </div>
        </div>
      </section>
      <section
        className="wrap catalog"
        id="servicios"
        aria-labelledby="catalog-title"
      >
        <div className="flex items-center justify-between section-heading">
          <h2 id="catalog-title">Nuestros servicios</h2>
          <div className="flex gap-2.5">
            <button
              onClick={() => move(-1)}
              className="circle"
              aria-label="Servicios anteriores"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              onClick={() => move(1)}
              className="circle"
              aria-label="Servicios siguientes"
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
        <div className="service-track" ref={track}>
          {services.map((s) => (
            <button key={s.id} className="tile" onClick={() => book(s.id)}>
              <img src={photo(s.photo || s.id)} alt="" loading="lazy" />
              <span className="tile-info">
                <strong>{s.name}</strong>
                <span>{s.duration} min</span>
              </span>
            </button>
          ))}
        </div>
      </section>
      <section
        className="wrap staff-list"
        id="equipo"
        aria-labelledby="team-title"
      >
        <div className="section-heading">
          <h2 id="team-title">Nuestros profesionales</h2>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-5">
          {professionals.map((p) => (
            <button
              key={p.id}
              className="tile staff-tile"
              onClick={() => book(undefined, p.id)}
            >
              <img src={photo(p.photo || p.id)} alt="" loading="lazy" />
              <span className="tile-info">
                <strong>{p.name}</strong>
                <span>{p.specialty}</span>
              </span>
            </button>
          ))}
        </div>
      </section>
      <footer className="wrap text-center text-sm text-neutral-400">
        La Donna Salón &amp; Spa · Reservas en línea
      </footer>
    </main>
  );
}
