import { useEffect, useState } from "react";
import { Users, BookOpen, Shield } from "lucide-react";
import { authClient } from "./auth-client";
import Login from "./Login";

function App() {
  const { data, isPending, error, refetch } = authClient.useSession();
  const login = /^\/login\/?$/.test(window.location.pathname);
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (login && data) window.location.replace("/");
  }, [login, data]);

  async function signOut() {
    setLeaving(true);
    setFailed(false);
    try {
      const result = await authClient.signOut();
      if (result.error) throw result.error;
      window.location.replace("/login");
    } catch {
      setFailed(true);
      setLeaving(false);
    }
  }

  return (
    <div className="min-h-dvh bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5">
          <a href="/" className="flex items-center gap-2 font-serif text-lg sm:text-xl">
            <img src="/die.svg" width="32" height="32" alt="" />
            D&D Character Creator
          </a>
          {!login && !isPending && (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              {failed && <span role="alert">Sign out failed. Try again.</span>}
              {data ? <>
                <span className="text-zinc-300">{data.user.name}</span>
                <button className="action" disabled={leaving} onClick={signOut}>
                  {leaving ? "Signing out…" : "Sign out"}
                </button>
              </> : <a className="action" href="/login">Sign in</a>}
            </div>
          )}
        </div>
      </header>
      {!login ? <Home /> : isPending || data ? (
        <p role="status" className="p-12 text-center">Checking session…</p>
      ) : error ? (
        <div role="alert" className="p-12 text-center">
          Couldn’t check your session. <button className="action" onClick={() => refetch()}>Retry</button>
        </div>
      ) : <Login />}
    </div>
  );
}

function Home() {
  const [status, setStatus] = useState("Connecting");

  useEffect(() => {
    fetch("/api/health")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Backend unavailable");
        }
        return response.json();
      })
      .then((data) => setStatus(data.status))
      .catch(() => setStatus("offline"));
  }, []);

  const features = [
    {
      title: "Characters",
      description: "Create and manage your D&D characters.",
      icon: Users,
    },
    {
      title: "Compendium",
      description: "Explore spells, classes, items and rules.",
      icon: BookOpen,
    },
    {
      title: "Administration",
      description: "Manage users and website content.",
      icon: Shield,
    },
  ];

  return (
      <main className="mx-auto max-w-6xl px-6 py-20">
        <p className="mb-4 text-sm uppercase tracking-widest text-amber-500">
          Your adventure begins here
        </p>

        <h1 className="mb-4 text-5xl font-bold">
          Forge your character.
        </h1>

        <p className="mb-12 max-w-xl text-lg text-zinc-400">
          Create characters, explore the rules and prepare
          for your next adventure.
        </p>

        <div className="grid gap-6 md:grid-cols-3">
          {features.map(({ title, description, icon: Icon }) => (
            <div
              key={title}
              className="rounded-xl border border-zinc-800 bg-zinc-900 p-6"
            >
              <Icon className="mb-4 text-amber-500" size={28} />
              <h2 className="mb-2 text-xl font-semibold">
                {title}
              </h2>
              <p className="text-zinc-400">{description}</p>
              <p className="mt-6 text-sm text-zinc-500">
                Coming soon
              </p>
            </div>
          ))}
        </div>

        <div className="mt-12 flex items-center gap-2 text-sm">
          <span
            className={`h-2 w-2 rounded-full ${
              status === "online"
                ? "bg-green-500"
                : "bg-red-500"
            }`}
          />
          Backend status: {status}
        </div>
      </main>
  );
}

export default App;
