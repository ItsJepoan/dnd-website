import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, Monitor, Smartphone } from "lucide-react";
import { authClient } from "./auth-client";

type Session = typeof authClient.$Infer.Session;

function PasswordForm({ required }: { required: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const currentPassword = String(values.get("current"));
    const newPassword = String(values.get("new"));
    if (newPassword !== values.get("confirm")) return setError("New passwords don’t match.");
    if (newPassword === currentPassword) return setError("Choose a different password.");
    setBusy(true);
    try {
      const result = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
      if (!result.error) {
        sessionStorage.setItem("passwordChanged", "yes");
        window.location.replace("/settings");
        return;
      }
      if (result.error.status === 401) {
        window.location.replace("/login?next=/settings&expired=1");
        return;
      }
      setError(result.error.status === 429 ? "Too many attempts. Wait a minute and try again."
        : result.error.code === "INVALID_PASSWORD" ? "Current password is incorrect."
        : "Couldn’t update your password. Check your details and try again.");
    } catch {
      setError("Connection lost. Sign in again to check whether the change went through.");
    }
    setBusy(false);
  }

  return (
    <form className="settings-card" onSubmit={submit} onInput={() => setError("")}>
      <h2><KeyRound size={20} />Change password</h2>
      <p className="text-sm text-zinc-400">Use 12–128 characters. Changing your password signs out all other devices.</p>
      <fieldset disabled={busy} className="mt-5 grid min-w-0 gap-4">
        <label>{required ? "Temporary password" : "Current password"}
          <input type="password" autoComplete="current-password" name="current" required />
        </label>
        <label>New password
          <input type="password" autoComplete="new-password" name="new" minLength={12} maxLength={128} required />
        </label>
        <label>Confirm new password
          <input type="password" autoComplete="new-password" name="confirm" minLength={12} maxLength={128} required />
        </label>
        {error && <p role="alert" className="text-red-300">{error}</p>}
        <button className="action justify-center">{busy ? "Updating…" : "Update password"}</button>
      </fieldset>
    </form>
  );
}

function Devices({ current }: { current: string }) {
  const [sessions, setSessions] = useState<Session["session"][]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, refresh] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error } = await authClient.listSessions();
        if (!active) return;
        if (error) throw error;
        setSessions(data);
      } catch {
        if (active) setError("Couldn’t load your sessions.");
      }
    }
    void load();
    return () => { active = false; };
  }, [revision]);

  function reload() {
    setSessions(undefined);
    setError("");
    refresh(value => value + 1);
  }

  async function revoke(token?: string) {
    setBusy(true);
    try {
      const result = token ? await authClient.revokeSession({ token }) : await authClient.revokeOtherSessions();
      if (result.error) throw result.error;
      reload();
    } catch {
      setError("Couldn’t confirm sign-out. Refresh your sessions and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="settings-card">
      <h2><Monitor size={20} />Active sessions</h2>
      <p className="text-sm text-zinc-400">Sign out any device you don’t recognize.</p>
      {error && <p role="alert" className="mt-4 text-red-300">{error}</p>}
      {!sessions && !error && <p role="status" className="my-4">Loading sessions…</p>}
      <ul className="my-4 divide-y divide-zinc-800">
        {sessions?.map(session => {
          const agent = session.userAgent ?? "";
          const browser = agent.match(/Edg|Firefox|Chrome|Safari/)?.[0] ?? "Browser";
          const Icon = /Mobile|Android|iPhone/.test(agent) ? Smartphone : Monitor;
          return (
            <li key={session.id} className="flex flex-wrap items-center gap-3 py-4">
              <Icon size={18} />
              <div className="min-w-0 flex-1 basis-36">
                <strong>{agent.includes("Edg/") ? "Edge" : browser}</strong>
                <p className="text-xs text-zinc-400">Signed in {new Date(session.createdAt).toLocaleString()}</p>
              </div>
              {session.id === current ? <span className="text-sm text-emerald-300">This device</span>
                : <button disabled={busy} onClick={() => revoke(session.token)}>Sign out</button>}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap justify-between gap-4 text-sm text-amber-200">
        <button disabled={busy} onClick={reload}>Refresh</button>
        {sessions?.some(item => item.id !== current) &&
          <button disabled={busy} onClick={() => revoke()}>Sign out other devices</button>}
      </div>
    </section>
  );
}

export default function Settings({ session }: { session: Session }) {
  const required = !!session.user.mustChangePassword;
  const [changed] = useState(() => sessionStorage.getItem("passwordChanged") === "yes");
  useEffect(() => { sessionStorage.removeItem("passwordChanged"); }, []);
  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="font-serif text-4xl">Account settings</h1>
      <p className="mt-2 break-all text-zinc-400">{session.user.email}</p>
      {required ? <p className="mt-5 text-amber-200">Replace your temporary password to continue.</p>
        : changed &&
          <p role="status" className="mt-5 text-emerald-300">Password updated. Other devices have been signed out.</p>}
      <div className="mt-7 grid items-start gap-6 md:grid-cols-2">
        <PasswordForm required={required} />
        {!required && <Devices current={session.session.id} />}
      </div>
    </main>
  );
}
