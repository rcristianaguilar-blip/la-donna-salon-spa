// Solo consultas sin iniciar sesión. El script no crea cuentas ni reservas.
import assert from "node:assert/strict";
import { projectUrl, publishableKey } from "../src/lib/public-config.ts";
const call = async (path, data) =>
  fetch(projectUrl + path, {
    headers: { apikey: publishableKey, "Content-Type": "application/json" },
    method: data ? "POST" : "GET",
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(30000),
  });
const rpc = async (name, q) => call("/rest/v1/rpc/ld_" + name, { q });
const catalog = await rpc("catalog");
assert.ok(catalog.ok, "Catálogo " + catalog.status);
const { services, staff } = await catalog.json();
console.log("Catálogo", services.length, staff.length);
const day = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Lima",
}).format(new Date(Date.now() + 86400000));
if (staff.length && services.length) {
  const response = await rpc("slots", {
    day,
    staff: staff[0].id,
    service: services[0].id,
  });
  assert.ok(response.ok);
  const slots = await response.json();
  assert.ok(slots.length > 0);
  for (const s of slots)
    assert.deepEqual(Object.keys(s).sort(), ["available", "day", "time"]);
  console.log("Disponibilidad sin datos personales", slots.length);
}
for (const name of ["account", "list", "settings"]) {
  const r = await rpc(name, name === "list" ? { admin: true } : undefined);
  console.log(name, r.status);
  assert.ok([401, 403, 404].includes(r.status));
}
const r = await call("/rest/v1/bookings?select=id&limit=0");
console.log("Acceso directo público a reservas", r.status);
assert.ok([401, 403, 404].includes(r.status));
const auth = await call("/auth/v1/settings");
if (auth.ok) {
  const s = await auth.json();
  console.log(
    "Correo habilitado",
    s.external?.email,
    "Confirmación automática",
    s.mailer_autoconfirm,
    "URL pública",
    s.site_url ?? "no visible",
  );
}

const linkTest = await rpc("guest", { action: "view", token: "0".repeat(64) });
assert.ok([401, 403].includes(linkTest.status));
assert.equal((await linkTest.json()).message, "LD_LINK");
const denied = await call("/rest/v1/booking_links?select=booking_id&limit=0");
assert.ok([401, 403, 404].includes(denied.status));
console.log(
  "OK Enlace no válido y acceso a la tabla privada de enlaces rechazados",
);
