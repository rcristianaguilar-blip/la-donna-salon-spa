import { useState, type FormEvent } from "react";
import { supabase, redirect } from "../lib/repository";
import { enableGoogle } from "../lib/public-config";
type Mode = "login" | "create" | "forgot" | "set";
export function Auth({
  activate = false,
  onReady,
}: {
  activate?: boolean;
  onReady: () => void;
}) {
  const [mode, setMode] = useState<Mode>(activate ? "set" : "login");
  const [email, setEmail] = useState(""),
    [pass, setPass] = useState(""),
    [repeat, setRepeat] = useState("");
  const [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  function choose(m: Mode) {
    setMode(m);
    setNotice("");
    setPass("");
    setRepeat("");
  }
  const titles = {
    login: "Iniciar sesión",
    create: "Crear cuenta",
    forgot: "Recuperar acceso",
    set: "Establecer contraseña",
  };
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (mode === "set" && pass !== repeat) {
      setNotice("Las contraseñas no coinciden.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      if (mode === "forgot") {
        const r = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: redirect(),
        });
        if (r.error) throw r.error;
        setNotice("Si existe una cuenta, recibirás un enlace de recuperación.");
        return;
      }
      if (mode === "set") {
        const r = await supabase.auth.updateUser({ password: pass });
        if (r.error) throw r.error;
      } else if (mode === "create") {
        const r = await supabase.auth.signUp({
          email: email.trim(),
          password: pass,
          options: { emailRedirectTo: redirect() },
        });
        if (r.error) throw r.error;
        if (!r.data.session) {
          choose("login");
          setNotice(
            "Confirma tu correo y vuelve a esta pantalla para iniciar sesión.",
          );
          return;
        }
      } else {
        const r = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password: pass,
        });
        if (r.error) throw r.error;
      }
      setPass("");
      setRepeat("");
      onReady();
    } catch (err) {
      const code = (err as { code?: string }).code;
      setNotice(
        code === "email_address_not_authorized"
          ? "El registro por correo todavía está limitado al equipo del salón."
          : code === "over_email_send_rate_limit"
            ? "Se alcanzó el límite temporal de correos. Inténtalo más tarde."
            : code === "invalid_credentials"
              ? "Correo o contraseña incorrectos."
              : code === "email_not_confirmed"
                ? "Confirma tu correo antes de iniciar sesión."
                : code === "weak_password"
                  ? "Usa una contraseña más segura."
                  : mode === "set"
                    ? "El enlace no está vigente. Solicita otro enlace."
                    : "No se pudo completar la solicitud. Revisa tu cuenta y la disponibilidad del servicio de correo.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <h1 className="step-title">{titles[mode]}</h1>
      <p className="muted">
        {mode === "set"
          ? "Define una contraseña privada de al menos 12 caracteres."
          : "Tu cuenta protege el acceso a tus citas."}
      </p>
      <form onSubmit={submit}>
        {mode !== "set" && (
          <label className="form-label">
            Correo electrónico
            <div className="field mt-2">
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </label>
        )}
        {mode !== "forgot" && (
          <label className="form-label">
            {mode === "login"
              ? "Contraseña"
              : "Nueva contraseña · Mínimo 12 caracteres"}
            <div className="field mt-2">
              <input
                type="password"
                required
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                minLength={mode === "login" ? 1 : 12}
                maxLength={72}
                value={pass}
                onChange={(e) => setPass(e.target.value)}
              />
            </div>
          </label>
        )}
        {mode === "set" && (
          <label className="form-label">
            Repite tu contraseña
            <div className="field mt-2">
              <input
                type="password"
                autoComplete="new-password"
                value={repeat}
                onChange={(e) => setRepeat(e.target.value)}
                required
              />
            </div>
          </label>
        )}
        {notice && (
          <p role="alert" className="notice">
            {notice}
          </p>
        )}
        <button className="primary mt-5" disabled={busy}>
          {busy
            ? "Un momento…"
            : mode === "forgot"
              ? "Enviar enlace"
              : titles[mode]}
        </button>
      </form>
      {mode === "login" && enableGoogle && (
        <button
          className="edit"
          onClick={() =>
            supabase.auth.signInWithOAuth({
              provider: "google",
              options: { redirectTo: redirect() },
            })
          }
        >
          Acceder con Google
        </button>
      )}
      {mode !== "set" && (
        <button
          className="edit"
          onClick={() => choose(mode === "login" ? "create" : "login")}
        >
          {mode === "login" ? "Crear cuenta" : "Ya tengo una cuenta"}
        </button>
      )}
      {(mode === "login" || mode === "set") && (
        <button className="edit" onClick={() => choose("forgot")}>
          Olvidé mi contraseña
        </button>
      )}
    </section>
  );
}
