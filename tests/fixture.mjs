// Solo para una base de pruebas desechable en loopback. Nunca apunta a Supabase.
import { readFileSync, readdirSync } from "node:fs";

import pg from "pg";
const url = process.env.TEST_DATABASE_URL;
if (!url || new URL(url).hostname !== "127.0.0.1")
  throw Error("Se requiere un PostgreSQL local vacío.");
const pool = new pg.Pool({ connectionString: url, max: 8 });
const a = "10000000-0000-4000-a000-000000000001",
  b = "10000000-0000-4000-a000-000000000002",
  admin = "10000000-0000-4000-a000-000000000003";
const sql = async (q, params) => (await pool.query(q, params)).rows;
async function as(uid, statement, args = []) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query(uid ? "set local role authenticated" : "set local role anon");
    await c.query("select set_config('request.jwt.claim.sub',$1,true)", [
      uid ?? "",
    ]);
    const result = await c.query(statement, args);
    await c.query("commit");
    return result.rows;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}
const rpc = async (user, name, data) =>
  (
    await as(
      user,
      "select public.ld_" + name + "(" + (data ? "$1" : "") + ") as x",
      data ? [data] : [],
    )
  )[0].x;
export { pool, a, b, admin, as, sql, rpc };
export async function prepare(beforeGuest) {
  if (
    (
      await sql(
        "select to_regnamespace('auth') as a,to_regnamespace('ld_private') as l",
      )
    )[0].a
  )
    throw Error("La base debe estar vacía");
  await sql(
    "create schema extensions;create schema auth;create role anon nologin;create role authenticated nologin;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,invited_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;",
  );
  for (const id of [a, b, admin])
    await sql("insert into auth.users values ($1,$2,now(),now())", [
      id,
      id + "@example.invalid",
    ]);
  for (const file of readdirSync("supabase/migrations").sort()) {
    if (beforeGuest && file.endsWith("_ld_guest_links.sql"))
      await beforeGuest();
    console.log(file);
    await sql(readFileSync("supabase/migrations/" + file, "utf8"));
  }
  await sql(
    readFileSync("supabase/first-admin.sql", "utf8").replace(
      "REEMPLAZAR_CON_UUID",
      admin,
    ),
  );
}
