// Regresión en una instancia aislada. No imprime credenciales ni enlaces privados.
import assert from "node:assert/strict";
import { prepare, pool, sql, admin, a, b, as, rpc } from "./fixture.mjs";
const guest = (q) => rpc(null, "guest", q);
const denied = (p) => assert.rejects(p, (e) => e.code === "42501");
const day = (
  await sql("select ((now() at time zone 'America/Lima')::date+5)::text d")
)[0].d;
const data = {
  day,
  staff: "p1",
  service: "corte",
  time: 480,
  price: null,
  duration: 45,
  name: "María Pérez",
  phone: "999111222",
};
const create = (extra) => guest({ ...data, action: "create", ...extra });
const view = (token) => guest({ action: "view", token });
let existing;
try {
  await prepare(async () => {
    existing = await rpc(a, "book", { ...data, staff: "p2" });
  });
  assert.deepEqual((await rpc(a, "list", {}))[0], { ...existing, history: [] });
  assert.equal(
    (await sql("select count(*)::int as n from ld_private.history"))[0].n,
    1,
  );
  console.log(
    "OK Se conservan la reserva, el propietario y el historial anteriores",
  );
  const x = await create({}),
    y = await create({ time: 570, name: "Inés Ruiz" });
  assert.match(x.token, /^[a-f0-9]{64}$/);
  assert.ok(y.token !== x.token);
  assert.equal((await sql("select count(*)::int n from auth.users"))[0].n, 3);
  assert.equal(
    (await sql("select count(*)::int n from ld_private.clients"))[0].n,
    1,
  );
  assert.equal((await view(x.token)).id, x.id);
  assert.equal((await view(y.token)).id, y.id);
  assert.ok(!("token" in (await view(x.token))));
  assert.equal(
    (
      await sql(
        "select token_hash=sha256(convert_to($1::text,'UTF8')) as correct from ld_private.booking_links where booking_id=$2",
        [x.token, x.id],
      )
    )[0].correct,
    true,
  );
  await denied(as(null, "select * from ld_private.booking_links"));
  await denied(as(admin, "select * from ld_private.booking_links"));
  await denied(as(null, "select * from ld_private.bookings"));
  await denied(as(null, "insert into ld_private.bookings default values"));
  await denied(as(null, "select ld_private.guest_target(null)"));
  await denied(rpc(null, "list", {}));
  await denied(rpc(null, "settings"));
  await denied(rpc(null, "manage", {}));
  assert.equal((await rpc(b, "list", {})).length, 0);
  assert.equal((await rpc(a, "list", {})).length, 1);
  assert.equal((await rpc(admin, "list", { admin: true })).length, 3);
  for (const token of [undefined, "", data.phone, x.id, "0".repeat(64)])
    await denied(view(token));
  await assert.rejects(
    guest({ action: "cancel", id: y.id, token: x.token, revision: 1 }),
    /LD_INVALID/,
  );
  await assert.rejects(
    guest({ action: "view", id: existing.id, token: x.token }),
    /LD_INVALID/,
  );
  await denied(rpc(null, "slots", { ...data, id: y.id, token: x.token }));
  await denied(rpc(b, "book", { ...data, id: x.id, revision: 1 }));
  await denied(
    rpc(b, "status", { id: y.id, status: "cancelada", revision: 1 }),
  );
  for (const invalid of [
    { role: "admin" },
    { status: "confirmada" },
    { token: y.token },
    { phone: "123" },
    { name: " " },
    { price: 0 },
    { duration: 30 },
    { time: 1310 },
  ])
    await assert.rejects(create(invalid), /LD_INVALID|LD_TERMS/);
  console.log(
    "OK Función anónima, huella, dos enlaces con el mismo número, acceso por rol y rechazo de datos manipulados",
  );
  const free = async (time, token) =>
    (await rpc(null, "slots", { ...data, token })).find(
      (s) => s.day === day && s.time === time,
    ).available;
  assert.equal(await free(480), false);
  assert.equal(await free(510), false);
  assert.equal(await free(480, x.token), true);
  assert.equal(await free(480, y.token), false);
  await assert.rejects(create({ time: 510 }), /LD_TAKEN/);
  const race = await Promise.allSettled(
    ["999222333", "999333444"].map((phone) => create({ time: 660, phone })),
  );
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    race.find((r) => r.status === "rejected").reason.message,
    "LD_TAKEN",
  );
  await assert.rejects(
    guest({ ...data, action: "move", time: 570, token: x.token, revision: 1 }),
    /LD_TAKEN/,
  );
  assert.equal((await view(x.token)).revision, 1);
  await rpc(admin, "status", { id: x.id, revision: 1, status: "confirmada" });
  await assert.rejects(
    guest({ action: "cancel", token: x.token, revision: 1 }),
    /LD_STALE/,
  );
  const moved = await guest({
    ...data,
    action: "move",
    time: 750,
    token: x.token,
    revision: 2,
  });
  assert.equal(moved.status, "pendiente");
  assert.ok(await free(480));
  await rpc(admin, "book", {
    ...data,
    id: x.id,
    time: 840,
    revision: 3,
    name: "No sustituir",
    phone: "999555555",
  });
  assert.equal((await view(x.token)).client_name, data.name);
  assert.equal((await view(x.token)).revision, 4);
  assert.equal((await rpc(admin, "account")).profile, null);
  await rpc(admin, "manage", {
    kind: "rules",
    notice_minutes: 10080,
    horizon_days: 90,
  });
  await assert.rejects(
    guest({ action: "cancel", token: x.token, revision: 4 }),
    /LD_NOTICE/,
  );
  await rpc(admin, "manage", {
    kind: "rules",
    notice_minutes: 0,
    horizon_days: 90,
  });
  await guest({ action: "cancel", token: x.token, revision: 4 });
  assert.ok(await free(840));
  assert.equal((await view(x.token)).status, "cancelada");
  assert.equal((await view(y.token)).revision, 1);
  console.log(
    "OK Simultaneidad, duración, reprogramación de ambos lados, plazo y cancelación",
  );
  await sql(
    "update ld_private.booking_links set revoked_at=now() where booking_id=$1",
    [x.id],
  );
  await denied(view(x.token));
  await sql(
    "update ld_private.bookings set starts=starts-interval '20 days',ends=ends-interval '20 days',revision=revision+1 where id=$1",
    [y.id],
  );
  await denied(view(y.token));
  for (const time of [900, 960, 1020, 1080, 1140])
    await create({ time, phone: "999888777" });
  await assert.rejects(create({ time: 1200, phone: "999888777" }), /LD_LIMIT/);
  console.log("OK Revocación, vencimiento y control de solicitudes repetidas");
} finally {
  await pool.end();
}
