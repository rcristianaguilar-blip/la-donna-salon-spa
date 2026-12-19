import assert from "node:assert/strict";
import { prepare, pool, sql, a, b, admin, rpc, as } from "./fixture.mjs";
const deny = async (p) => assert.rejects(p, (e) => e.code === "42501");
const ok = (s) => console.log("OK", s);
try {
  await prepare();
  const day = (
    await sql(
      "select ((now() at time zone 'America/Lima')::date+5)::text as day",
    )
  )[0].day;
  const q = {
    day,
    staff: "p1",
    service: "corte",
    time: 480,
    price: null,
    duration: 45,
    phone: "999111222",
    name: "Prueba",
  };
  assert.equal((await rpc(null, "catalog")).services.length, 7);
  const slots = await rpc(null, "slots", q);
  assert.equal(slots.length, 7 * 27);
  assert.deepEqual(Object.keys(slots[0]).sort(), ["available", "day", "time"]);
  await deny(rpc(null, "list", {}));
  await deny(rpc(null, "book", q));
  await deny(as(null, "select * from ld_private.bookings"));
  ok("catálogo público y disponibilidad sin datos de cliente");
  let one = await rpc(a, "book", q);
  assert.equal(one.status, "pendiente");
  assert.equal((await rpc(a, "list", {}))[0].id, one.id);
  assert.equal((await rpc(b, "list", {})).length, 0);
  assert.equal((await as(b, "select * from ld_private.clients")).length, 0);
  assert.equal((await as(b, "select * from ld_private.bookings")).length, 0);
  assert.equal((await rpc(admin, "list", { admin: true })).length, 1);
  await deny(rpc(b, "book", { ...q, id: one.id, revision: 1 }));
  await deny(rpc(b, "status", { ...one, status: "cancelada" }));
  await deny(rpc(b, "slots", { ...q, id: one.id }));
  await deny(rpc(b, "list", { admin: true }));
  await deny(rpc(a, "settings"));
  await deny(
    rpc(a, "manage", { kind: "rules", notice_minutes: 3, horizon_days: 90 }),
  );
  await deny(
    as(b, "insert into ld_private.admins(user_id) values(auth.uid())"),
  );
  await deny(as(a, "update ld_private.bookings set status='confirmada'"));
  await deny(rpc(a, "status", { ...one, status: "confirmada" }));
  ok("aislamiento RLS, privilegios y denegación de autoadministración");
  await assert.rejects(rpc(b, "book", { ...q, time: 510 }), /LD_TAKEN/);
  let won = await Promise.allSettled(
    [a, b].map((uid) => rpc(uid, "book", { ...q, time: 540 })),
  );
  assert.equal(won.filter((i) => i.status === "fulfilled").length, 1);
  assert.equal(
    won.find((i) => i.status === "rejected").reason.message,
    "LD_TAKEN",
  );
  await assert.rejects(
    sql(
      "insert into ld_private.bookings(client_id,staff_id,service_id,starts,ends,duration,service_name,staff_name,client_name,phone) select client_id,staff_id,service_id,starts,ends,duration,service_name,staff_name,client_name,phone from ld_private.bookings where id=$1",
      [one.id],
    ),
    (e) => e.code === "23P01",
  );
  ok(
    "dos transacciones concurrentes, cruce parcial y exclusión GiST independiente",
  );
  const parallel = await rpc(b, "book", { ...q, staff: "p2" });
  assert.equal(parallel.time, undefined);
  assert.equal(parallel.staff_id, "p2");
  one = await rpc(admin, "status", {
    id: one.id,
    revision: 1,
    status: "confirmada",
  });
  assert.equal(
    (
      await sql(
        "select * from ld_private.outbox where booking_id=$1 and state='pendiente'",
        [one.id],
      )
    ).length,
    3,
  );
  await assert.rejects(
    rpc(admin, "manage", {
      kind: "block",
      staff: "p1",
      starts: day + "T08:15",
      ends: day + "T09:00",
      reason: "Pausa",
    }),
    /LD_FUTURE/,
  );
  await assert.rejects(
    rpc(admin, "manage", { kind: "staff", id: "p1", active: false }),
    /LD_FUTURE/,
  );
  const old = (await rpc(admin, "settings")).services[0];
  await rpc(admin, "manage", {
    ...old,
    kind: "service",
    price: 40,
    duration: 60,
  });
  await assert.rejects(rpc(b, "book", { ...q, time: 600 }), /LD_TERMS/);
  one = await rpc(a, "book", {
    ...q,
    id: one.id,
    revision: one.revision,
    time: 600,
  });
  assert.equal(one.duration, 45);
  assert.equal(one.price, null);
  assert.equal(one.status, "pendiente");
  assert.equal(
    (
      await sql(
        "select count(*)::int as n from ld_private.outbox where booking_id=$1 and state='anulado'",
        [one.id],
      )
    )[0].n,
    3,
  );
  assert.ok((await rpc(null, "slots", q))[0].available);
  ok(
    "precio y duración históricos, reprogramación, protección de ausencias y recordatorios invalidados",
  );
  await rpc(a, "status", {
    id: one.id,
    revision: one.revision,
    status: "cancelada",
  });
  const replacement = await rpc(b, "book", {
    ...q,
    time: 600,
    duration: 60,
    price: 40,
  });
  assert.equal(replacement.price, 40);
  const entries = await rpc(admin, "list", {
    admin: true,
    service: "corte",
    staff: "p1",
    day,
    status: "cancelada",
  });
  assert.equal(entries[0].history.length, 4);
  const week = (await rpc(admin, "settings")).shifts
    .filter((h) => h.staff_id === "p3")
    .map((h) => ({ ...h, pause_start: 540, pause_end: 600 }));
  await rpc(admin, "manage", { kind: "week", staff: "p3", days: week });
  assert.equal(
    (await rpc(null, "slots", { ...q, staff: "p3" }))[1].available,
    false,
  );
  const block = await rpc(admin, "manage", {
    kind: "block",
    staff: "p4",
    starts: day + "T08:00",
    ends: day + "T11:00",
    reason: "Descanso",
  });
  assert.equal(
    (await rpc(null, "slots", { ...q, staff: "p4" }))[0].available,
    false,
  );
  await rpc(admin, "manage", { kind: "unblock", staff: "p4", id: block.id });
  assert.ok((await rpc(null, "slots", { ...q, staff: "p4" }))[0].available);
  ok(
    "cancelación libera el horario, filtros administrativos, historial, pausas y ausencias",
  );
  await sql("update auth.users set email_confirmed_at=null where id=$1", [
    admin,
  ]);
  await deny(rpc(admin, "settings"));
  ok("cuenta administrativa sin verificar bloqueada");
} catch (e) {
  console.error(
    e.message,
    e.where || "",
    e.position || "",
    e.stack?.split("\n").slice(-3),
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
