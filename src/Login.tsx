import { useState, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, KeyRound, Mail } from "lucide-react";
import { authClient } from "./auth-client";

export default function Login({ destination, expired }: { destination: string; expired: boolean }) {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const { error } = await authClient.signIn.email({
        email: String(fields.get("email")).trim(),
        password: String(fields.get("password")),
      });
      if (!error) {
        window.location.replace(destination);
        return;
      }
      if (error.status === 429) {
        setMessage("Too many attempts. Wait a minute before trying again.");
      } else if (error.status >= 500) {
        setMessage("Sign-in is unavailable. Please try again later.");
      } else {
        setMessage("Check your email and password and try again.");
      }
    } catch {
      setMessage("Couldn’t reach the server. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <main className="login">
      <section className="panel" aria-labelledby="welcome">
        <div className="vista" aria-hidden="true" />
        <form onSubmit={submit} aria-busy={busy} onInput={() => setMessage("")}>
          <h1 id="welcome" className="font-serif text-4xl text-amber-50">Welcome back</h1>
          <p className="mt-2 mb-7 text-zinc-400">
            {expired ? "Your session ended. Please sign in again." : "Sign in to continue your adventure."}
          </p>
          <label htmlFor="email">Email address</label>
          <div className="field">
            <Mail size={18} />
            <input id="email" name="email" type="email" autoComplete="username"
              placeholder="you@example.com" required disabled={busy} />
          </div>
          <label htmlFor="password">Password</label>
          <div className="field">
            <KeyRound size={18} />
            <input id="password" name="password" type={visible ? "text" : "password"}
              autoComplete="current-password" required disabled={busy} />
            <button type="button" className="p-3 hover:text-amber-200"
              aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => setVisible(!visible)}>
              {visible ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
          {message && <p role="alert" className="mb-4 text-sm text-red-300">{message}</p>}
          <button type="submit" className="action w-full justify-center py-3" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"} <ArrowRight size={18} />
          </button>
          <details className="mt-5 text-sm text-zinc-400">
            <summary className="cursor-pointer text-amber-200">Forgot your password?</summary>
            <p className="mt-2">Contact a site administrator privately. After verifying your identity, they can give you a temporary password. Sign in with it and choose a new password.</p>
          </details>
        </form>
      </section>
    </main>
  );
}
