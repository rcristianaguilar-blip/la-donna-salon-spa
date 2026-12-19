import test from "node:test";
import assert from "node:assert/strict";
import {
  addDays,
  clock,
  currentMoment,
  slots,
  validateClient,
} from "../src/lib/agenda.ts";
import { hours, professionals, services } from "../src/data/salon.ts";

const now = { date: "2026-12-18", time: 480 };
const date = "2026-12-19";
const free = { ...professionals[0], blocked: [] };
const booking = {
  staffId: free.id,
  serviceId: "corte",
  date,
  time: 480,
  duration: 45,
  id: "1",
};
const available = (duration, staff = free, day = date, edit) =>
  slots(hours, staff, day, duration, [booking], now, edit)
    .filter((x) => x.available)
    .map((x) => x.time);

test("Hay siete servicios editables y cuatro agendas independientes", () => {
  assert.deepEqual(
    services.map((s) => s.duration),
    [45, 45, 120, 120, 45, 60, 60],
  );
  assert.equal(professionals.length, 4);
  assert.ok(available(45, professionals[1]).includes(480));
  assert.ok(available(45, free, addDays(date, 1)).includes(480));
  assert.ok(!available(45, professionals[0]).includes(600));
  assert.ok(available(45, professionals[1]).includes(600));
});
test("Una cita de 45 min bloquea el comienzo de las 8 y las 8:30, pero no las 9", () => {
  assert.equal(available(45)[0], 540);
  assert.equal(available(45, free, date, "1")[0], 480);
});
test("No hay cruces parciales ni excesos del cierre a las 22", () => {
  const taken = { ...booking, time: 600, duration: 120 };
  const times = slots(hours, free, date, 120, [taken], now)
    .filter((t) => t.available)
    .map((t) => t.time);
  assert.ok(times.includes(480));
  assert.ok(!times.includes(510));
  assert.ok(!times.includes(690));
  assert.ok(times.includes(720));
  assert.equal(times.at(-1), 1200);
  assert.equal(available(45).at(-1), 1260);
  assert.equal(available(60).at(-1), 1260);
  assert.ok(times.every((t) => t % 30 === 0));
});
test("La agenda usa Lima y descarta el pasado", () => {
  const instant = currentMoment(hours.zone, new Date("2026-12-19T02:00:03Z"));
  assert.equal(instant.date, now.date);
  assert.equal(instant.time, 1260.05);
  assert.ok(
    !slots(hours, free, now.date, 45, [], instant).some((x) => x.available),
  );
  assert.equal(available(60, free, "2026-12-17").length, 0);
  assert.equal(clock(720), "12:00 p. m.");
  assert.equal(clock(1320), "10:00 p. m.");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
});
test("Valida el nombre y el número móvil del cliente", () => {
  assert.deepEqual(
    validateClient({ name: "Ángela Pérez", phone: "+51 999 000 111" }),
    { name: "", phone: "" },
  );
  for (const phone of ["", "012345678", "9999999999", "texto"]) {
    const e = validateClient({ name: "21", phone });
    assert.ok(e.name && e.phone);
  }
});
