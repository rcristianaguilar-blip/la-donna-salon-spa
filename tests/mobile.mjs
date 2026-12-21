// La interfaz llama al SDK real. Se simulan Auth y el transporte REST sobre un PostgreSQL desechable.
import { chromium } from "@playwright/test";
import { prepare, pool, a, b, admin, rpc } from "./fixture.mjs";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const base = "https://donna.invalid/la-donna-salon-spa/";
const prefix = "/la-donna-salon-spa/";
const users = { a, b, admin };
const tokens = new Map();
const errors = [];
let browser, page;
function session(id) {
  const key = randomUUID();
  const user = {
    id,
    email: id + "@example.invalid",
    app_metadata: { provider: "email" },
    user_metadata: {},
    aud: "authenticated",
    role: "authenticated",
  };
  tokens.set(key, user);
  return {
    access_token: key,
    refresh_token: randomUUID(),
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user,
  };
}
try {
  await prepare();
  browser = await chromium.launch({
    ...(process.env.BROWSER_EXECUTABLE
      ? { executablePath: process.env.BROWSER_EXECUTABLE }
      : { channel: process.env.BROWSER_CHANNEL || "chrome" }),
    headless: true,
  });
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    locale: "es-PE",
    isMobile: true,
    hasTouch: true,
    permissions: ["clipboard-read", "clipboard-write"],
    reducedMotion: "reduce",
    timezoneId: "America/Lima",
  });
  await ctx.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname;
    if (req.url().startsWith(base)) {
      const fname = path.slice(prefix.length) || "index.html";
      if (
        !/^(index.html|salon\.(css|js)|media\/[a-z0-9_-]+\.(svg|webp))$/.test(
          fname,
        )
      )
        return route.abort();
      let body = readFileSync("docs/" + fname);
      if (fname === "salon.css" && version)
        body = Buffer.concat([body, Buffer.from("body{--prueba:1}")]);
      return route.fulfill({
        body,
        contentType: {
          html: "text/html",
          css: "text/css",
          js: "text/javascript",
          webp: "image/webp",
          svg: "image/svg+xml",
        }[fname.split(".").at(-1)],
      });
    }
    const token = req.headers().authorization?.replace("Bearer ", ""),
      user = tokens.get(token);
    if (path === "/auth/v1/token")
      return route.fulfill({
        json: session(users[req.postDataJSON().email.split("@")[0]]),
      });
    if (path === "/auth/v1/logout") return route.fulfill({ status: 204 });
    if (path === "/auth/v1/user" && user) return route.fulfill({ json: user });
    const match = path.match(
      /^\/rest\/v1\/rpc\/ld_(catalog|slots|account|book|list|status|settings|manage|guest)$/,
    );
    if (!match) return route.abort();
    try {
      return await route.fulfill({
        json: await rpc(user?.id, match[1], req.postDataJSON()?.q),
      });
    } catch (e) {
      return route.fulfill({
        status: 400,
        json: { code: e.code, message: e.message },
      });
    }
  });
  let version = 0;
  const open = async (hash = "") => {
    page = await ctx.newPage();
    page.setDefaultTimeout(7000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    await page.goto(base + hash);
    await page.locator(".panel,.hero").first().waitFor();
  };
  const tap = (name) =>
    page.getByRole("button", { name, exact: true }).first().tap();
  const visible = (txt) =>
    page.getByText(txt, { exact: false }).first().waitFor();
  const fits = async () =>
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  const login = async (key) => {
    await page.locator("input[type=email]").fill(key + "@example.invalid");
    await page.locator("input[type=password]").fill(randomUUID());
    await tap("Iniciar sesión");
  };
  await open();
  for (const width of [320, 390, 768, 1280, 375]) {
    await page.setViewportSize({ width, height: 812 });
    await fits();
  }
  await tap("Reservar cita");
  await page.locator(".choice").first().tap();
  await tap("Continuar · 45 min");
  await tap("Continuar con Profesional 1");
  await page.locator(".days button").nth(2).tap();
  await page.locator(".times button:enabled").first().tap();
  await tap("Continuar");
  await page.locator("#name").waitFor();
  assert.equal(await page.locator("input").count(), 2);
  assert.equal(
    await page.locator("input[type=email],input[type=password]").count(),
    0,
  );
  await page.locator("#name").fill("Cliente Alba");
  await page.locator("#phone").fill("999111222");
  await tap("Revisar mi cita");
  await fits();
  await tap("Confirmar cita");
  await visible("pendiente de confirmación");
  await tap("Copiar enlace privado");
  await visible("Enlace copiado");
  const link = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(
    /^https:\/\/rcristianaguilar-blip\.github\.io\/la-donna-salon-spa\/#reserva=[a-f0-9]{64}$/.test(
      link,
    ),
  );
  const hash = new URL(link).hash;
  const key = hash.split("=")[1];
  const view = () => rpc(null, "guest", { action: "view", token: key });
  assert.equal((await view()).client_name, "Cliente Alba");
  assert.ok(
    await page.evaluate(() => !localStorage.length && !sessionStorage.length),
  );
  console.log(
    "OK Reserva táctil con nombre y celular, sin registro. Copia del enlace privado",
  );
  await page.close();
  version++;
  await open();
  await tap("Reservas");
  await visible("Consultar reserva");
  assert.equal(await page.getByText("Cliente Alba").count(), 0);
  await page.locator("input[placeholder^=https]").fill(link);
  await tap("Consultar reserva");
  await visible("Cliente Alba");
  await fits();
  await tap("Cerrar reserva");
  await visible("Consultar reserva");
  assert.equal(await page.getByText("Cliente Alba").count(), 0);
  await page.close();
  await open("#reserva=" + "0".repeat(64));
  await visible("ya venció");
  assert.equal(await page.getByText("Cliente Alba").count(), 0);
  await page.close();
  await open(hash);
  await visible("Cliente Alba");
  assert.ok(!page.url().includes("reserva="));
  await tap("Reprogramar");
  await tap("Continuar · 45 min");
  await tap("Continuar con Profesional 1");
  await page.locator(".times button:enabled").nth(1).tap();
  await tap("Continuar");
  await tap("Revisar mi cita");
  await tap("Confirmar cambios");
  await visible("pendiente de confirmación");
  await tap("Ver enlace");
  assert.ok((await page.locator("input[readonly]").inputValue()) === link);
  assert.equal((await view()).revision, 2);
  console.log(
    "OK Enlace válido e inválido, datos aislados, cambio de CSS y reprogramación sin sesión",
  );
  await page.close();
  await open();
  await tap("Reservas");
  await tap("Administración");
  await visible("Iniciar sesión");
  assert.equal(await page.getByText("Crear cuenta").count(), 0);
  await login("b");
  await visible("no tiene acceso");
  await tap("Cerrar sesión");
  await tap("Administración");
  await login("admin");
  await visible("Cliente Alba");
  await tap("Confirmar");
  await visible("Cita confirmada");
  await page.locator("summary").first().tap();
  await fits();
  await tap("Reprogramar");
  await tap("Continuar · 45 min");
  await tap("Continuar con Profesional 1");
  await page.locator(".times button:enabled").nth(3).tap();
  await tap("Continuar");
  await tap("Confirmar cambios");
  await visible("Se guardó la reprogramación");
  await visible("Cliente Alba");
  assert.equal((await view()).revision, 4);
  await tap("Horarios");
  await visible("Lunes");
  await page.locator("summary").first().tap();
  await fits();
  await tap("Profesionales");
  await tap("Agregar profesional");
  await fits();
  await page.locator("input[name=name]").fill("Prueba local");
  await page.locator("input[name=specialty]").fill("Manicure");
  await tap("Guardar profesional");
  await visible("Prueba local");
  await tap("Servicios");
  await tap("Agregar servicio");
  await fits();
  await page.locator("input[name=name]").fill("Servicio local");
  await page.locator("input[name=detail]").fill("Prueba");
  await page.locator("input[name=price]").fill("31");
  await tap("Guardar servicio");
  await visible("Servicio local");
  await tap("Reglas");
  await visible("Plazos de reserva");
  await fits();
  await page
    .locator(".management")
    .first()
    .getByRole("button", { name: "Reservas", exact: true })
    .tap();
  await visible("Cliente Alba");
  await visible("Cliente Alba");
  await tap("Cerrar sesión");
  await visible("Consultar reserva");
  await page.close();
  await open(hash);
  await visible("Cliente Alba");
  await tap("Cancelar cita");
  await visible("cancelada");
  assert.equal((await view()).status, "cancelada");
  assert.equal(await page.getByText("Reprogramar").count(), 0);
  console.log(
    "OK Administración móvil, historial, confirmación, reprogramación, catálogo y cancelación",
  );
  await page.close();
  const invite = session(admin);
  await open(
    "#access_token=" +
      invite.access_token +
      "&refresh_token=" +
      invite.refresh_token +
      "&expires_in=3600&token_type=bearer&type=invite",
  );
  await visible("Establecer contraseña");
  const temporary = randomUUID();
  for (const input of await page.locator("input[type=password]").all())
    await input.fill(temporary);
  await tap("Establecer contraseña");
  await visible("Administración");
  assert.ok(!page.url().includes("access_token"));
  assert.deepEqual(errors, []);
  console.log("OK Activación por invitación simulada y limpieza de la URL");
} catch (e) {
  console.error(
    e.message.slice(0, 500).replace(/[a-f0-9]{64}/g, "<token>"),
    errors,
  );
  if (page && !page.isClosed())
    console.error((await page.locator("body").innerText()).slice(0, 500));
  process.exitCode = 1;
} finally {
  await browser?.close();
  await pool.end();
}
