import { useRef, useState } from "react";
import { Check, Clock3, Search, X } from "lucide-react";
import { useCatalog } from "./Catalog";
import { money } from "../lib/repository";
import { photo, type Professional } from "../data/salon";

export function ServiceList({
  selected,
  select,
  searching,
}: {
  selected: string;
  select: (id: string) => void;
  searching: boolean;
}) {
  const { services } = useCatalog();
  const [query, setQuery] = useState("");
  const normalize = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const filtered = services.filter((s) =>
    normalize(s.name + " " + s.detail).includes(normalize(query.trim())),
  );
  return (
    <>
      {searching && (
        <label className="search-field mb-4">
          <Search size={19} />
          <input
            autoFocus
            aria-label="Buscar un servicio"
            placeholder="Buscar un servicio"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              select("");
            }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Borrar búsqueda"
            >
              <X size={18} />
            </button>
          )}
        </label>
      )}
      {!filtered.length && (
        <p className="text-neutral-300">
          No encontramos ese servicio. Prueba con otro nombre.
        </p>
      )}
      <div className="flex flex-col gap-2.5">
        {filtered.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={s.id === selected}
            className="choice"
            onClick={(e) => {
              select(s.id);
              const row = e.currentTarget;
              window.setTimeout(() => {
                if (
                  row.isConnected &&
                  row.getBoundingClientRect().bottom > window.innerHeight - 112
                )
                  row.scrollIntoView({ block: "center", behavior: "smooth" });
              }, 260);
            }}
          >
            <span className="choice-label">
              <span className="radio">
                {s.id === selected && <Check size={13} strokeWidth={3} />}
              </span>
              <span className="flex flex-col text-left">
                <strong>{s.name}</strong>
                <small>
                  {s.detail}
                  {s.price != null ? " · " + money(s.price) : ""}
                </small>
              </span>
              <span className="duration">
                <Clock3 size={15} />
                {s.duration} min
              </span>
            </span>
            <span className="expander">
              <span>
                {s.id === selected && (
                  <img src={photo(s.photo || s.id)} alt="" />
                )}
              </span>
            </span>
          </button>
        ))}
      </div>
    </>
  );
}

export function TeamPicker({
  staff,
  select,
}: {
  staff: Professional;
  select: (id: string) => void;
}) {
  const { staff: professionals } = useCatalog();
  const touch = useRef<number | null>(null);
  const index = professionals.indexOf(staff);
  function shift(dir: number) {
    select(
      professionals[(index + dir + professionals.length) % professionals.length]
        .id,
    );
  }
  return (
    <div className="team-picker">
      <div
        className="portrait"
        onTouchStart={(e) => {
          touch.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touch.current === null) return;
          const diff = touch.current - e.changedTouches[0].clientX;
          if (Math.abs(diff) > 45) shift(diff > 0 ? 1 : -1);
          touch.current = null;
        }}
      >
        <img key={staff.id} src={photo(staff.photo || staff.id)} alt="" />
        <div className="profile-name" key={staff.name} aria-live="polite">
          {staff.name}
        </div>
        <p className="specialty">{staff.specialty}</p>
      </div>
      <h1 className="step-title">Elige tu profesional</h1>
      <div className="numbers" role="group" aria-label="Profesionales">
        {professionals.map((p, i) => (
          <button
            key={p.id}
            aria-label={p.name}
            aria-pressed={staff === p}
            onClick={() => select(p.id)}
          >
            {i + 1}
          </button>
        ))}
      </div>
    </div>
  );
}
