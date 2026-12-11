import { useEffect, useState } from "react";
import { Dices, Users, BookOpen, Shield } from "lucide-react";

function App() {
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
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800">
        <div className="mx-auto flex max-w-6xl items-center gap-3 p-6">
          <Dices className="text-amber-500" size={30} />
          <span className="text-xl font-bold">
            D&D Character Creator
          </span>
        </div>
      </header>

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
    </div>
  );
}

export default App;