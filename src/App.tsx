import "./campaigns.css";
import { lazy, Suspense, useEffect, useState } from "react";
import { Bell, Users, BookOpen, Shield, CircleUserRound, ChevronDown, LogOut } from "lucide-react";
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from "react-router";
import { authClient } from "./auth-client";
import Login from "./Login";
import Administration from "./Administration";
import Settings from "./Settings";
import Library from "./Library";

import {useSocial,incoming,invited,refreshParty,type Social} from "./social";
const Campaigns=lazy(()=>import("./Campaigns"));

function App() {
  return <BrowserRouter><Layout /></BrowserRouter>;
}

type User = typeof authClient.$Infer.Session.user;

function Account({ user }: { user: User }) {
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);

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
    <div className="relative">
      <button className="account-trigger" popoverTarget="account" aria-label="Account menu">
        <CircleUserRound size={20} />
        <span className="hidden max-w-36 truncate sm:block">{user.name}</span>
        <ChevronDown size={16} />
      </button>
      <div id="account" popover="auto">
        <strong>{user.name}</strong>
        <p className="text-sm text-zinc-400">{user.email}</p>
        <p className="my-3 text-xs uppercase tracking-widest text-amber-300">
          {user.role === "admin" ? "Administrator" : "Player"}
        </p>
        <Link className="block py-3 hover:text-amber-200" to="/settings"
          onClick={() => document.getElementById("account")?.hidePopover()}>Account settings</Link>
        {failed && <p role="alert">Sign out failed. Try again.</p>}
        <button className="flex w-full items-center gap-2 border-t border-zinc-700 pt-3 hover:text-amber-200"
          disabled={leaving} onClick={signOut}>
          <LogOut size={16} /> {leaving ? "Signing out…" : "Sign out"}
        </button>
      </div>
    </div>
  );
}

function SocialMenus({user,social,count}:{user:User;social:{data?:Social;failed?:boolean};count:number}){
  const [active,setActive]=useState("");
  const location=useLocation();
  useEffect(()=>{
    for(const id of ["friends","notifications"]){
      const panel=document.getElementById(id);
      if(location.state?.menu===id)panel?.showPopover();
      else if(panel?.matches(":popover-open"))panel.hidePopover();
    }
  },[location]);
  return <>{(["friends","notifications"] as const).map(id=>{
    const friends=id==="friends";
    const title=friends?"Friends":"Notifications";
    return <div key={id}>
      <button popoverTarget={id} title={title} aria-label={friends?title:title+" · "+count+" pending"}
        className="relative p-2 text-amber-200">
        {friends?<Users size={20}/>:<Bell size={20}/>}
        {!friends&&count>0&&<span className="absolute -top-1 -right-1 rounded-full bg-red-700 px-1.5 text-xs text-white">{count}</span>}
      </button>
      <div id={id} popover="auto" className="social-menu" aria-label={title} role="region"
        onToggle={e=>{
          const panel=e.currentTarget;
          if(panel.matches(":popover-open")){
            setActive(id);refreshParty();
            const top=panel.previousElementSibling!.getBoundingClientRect().bottom+8;
            panel.style.setProperty("--menu-top",top+"px");
          }else setActive(previous=>previous===id?"":previous);
        }}>
        {active===id&&<Suspense fallback={<p>Loading…</p>}>
          <Campaigns user={user} social={social.data} failed={social.failed} notifications={!friends} friendList={friends}/>
        </Suspense>}
      </div>
    </div>;
  })}</>;
}

function Layout() {
  const { data, isPending, error, refetch } = authClient.useSession();
  const { pathname, search } = useLocation();
  const user = data?.user;
  const social=useSocial<Social>(user&&!user.mustChangePassword?"/api/social/state?viewer="+encodeURIComponent(user.id):"");
  useEffect(()=>{
    if(pathname==="/campaigns")refreshParty();
  },[pathname,search]);
  const count=social.data?(social.data.shares?.length??0)+social.data.people.filter(incoming).length+social.data.campaigns.filter(invited).length:0;
  const admin = user?.role === "admin";
  const params = new URLSearchParams(search);
  const next = params.get("next");
  const destination = next === "/admin" || next === "/settings" || next?.startsWith("/dashboard?") || next==="/notifications" || next==="/friends" || next==="/campaigns" || next?.startsWith("/campaigns?")
    ? next : "/dashboard";
  const login = pathname === "/login" || pathname === "/login/";

  useEffect(() => {
    if (!data) return;
    const remaining = new Date(data.session.expiresAt).getTime() - Date.now();
    const timer = window.setTimeout(() => refetch(), Math.max(0, remaining));
    return () => clearTimeout(timer);
  }, [data, refetch]);

  function protectedPage(path: "/dashboard" | "/admin" | "/settings" | "/campaigns") {
    if (!user) {
      const target = (path === "/dashboard" || path==="/campaigns") && search ? encodeURIComponent(path + search) : path;
      return <Navigate replace to={"/login?next=" + target + (wasSignedIn ? "&expired=1" : "")} />;
    }
    if(path==="/campaigns")return <Suspense fallback={<p>Loading…</p>}>
      <Campaigns key={user.id+path+search} user={user} social={social.data} failed={social.failed} notifications={false} friendList={false}/>
    </Suspense>;
    if (path === "/settings" && data) return <Settings key={user.id} session={data} />;
    const adminOnly = path === "/admin";
    if (adminOnly && !admin) return <Notice title="Access denied" message="This page requires an administrator account." />;
    if (adminOnly) return <Administration currentId={user.id} />;
    return <Library user={user} key={user.id} />;
  }

  const [wasSignedIn, setWasSignedIn] = useState(false);
  if (user && !wasSignedIn) setWasSignedIn(true);

  return (
    <div className="min-h-dvh bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <Link to="/" className="flex items-center gap-2 font-serif text-base sm:text-xl">
            <img src="/die.svg" width="32" height="32" alt="" />
            D&D Character Creator
          </Link>
          {user ? <>
            {!user.mustChangePassword && <nav aria-label="Main" className="order-last flex flex-wrap w-full gap-x-4 gap-y-2 text-sm md:order-none md:mr-auto md:ml-8 md:w-auto">
              <NavLink to="/dashboard">Dashboard</NavLink>
              <NavLink to="/campaigns">Campaigns</NavLink>
              {admin && <NavLink to="/admin">Administration</NavLink>}
            </nav>}
            <div className="flex items-center gap-2">
              {!user.mustChangePassword&&<SocialMenus key={user.id} user={user} social={social} count={count}/>}
              <Account user={user} />
            </div>
          </> : !login && !isPending && <Link className="action" to="/login">Sign in</Link>}
        </div>
      </header>
      {isPending ? <p role="status" className="p-12 text-center">Checking session…</p>
        : error ? <div role="alert" className="p-12 text-center">
          Couldn’t check your session. <button className="action" onClick={() => refetch()}>Retry</button>
        </div> : user?.mustChangePassword && pathname !== "/settings" ? <Navigate replace to="/settings" /> : (
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={user ? <Navigate replace to={destination} />
              : <Login destination={destination} expired={params.has("expired")} />} />
            <Route path="/dashboard" element={protectedPage("/dashboard")} />
            <Route path="/campaigns" element={protectedPage("/campaigns")} />
            <Route path="/friends" element={<Navigate replace to="/dashboard" state={{menu:"friends"}}/>} />
            <Route path="/notifications" element={<Navigate replace to="/dashboard" state={{menu:"notifications"}}/>} />
            <Route path="/admin" element={protectedPage("/admin")} />
            <Route path="/settings" element={protectedPage("/settings")} />
            <Route path="*" element={<Notice title="Page not found" message="This address doesn’t match a page." />} />
          </Routes>
        )}
    </div>
  );
}

function Notice({ title, message }: { title: string; message: string }) {
  return (
    <main className="mx-auto max-w-xl px-5 py-24 text-center">
      <h1 className="font-serif text-4xl">{title}</h1>
      <p className="my-6 text-zinc-400">{message}</p>
      <Link to="/" className="action">Back home</Link>
    </main>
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
      to: "/dashboard",
    },
    {
      title: "Compendium",
      description: "Explore 2014 and 2024 classes, species, backgrounds, spells and feats.",
      icon: BookOpen,
      to: "/dashboard?view=compendium",
    },
    {
      title: "Administration",
      description: "Manage users and website content.",
      icon: Shield,
      to: "/admin",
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
          {features.map(({ title, description, icon: Icon, to }) => (
            <Link to={to}
              key={title}
              className="rounded-xl border border-zinc-800 bg-zinc-900 p-6"
            >
              <Icon className="mb-4 text-amber-500" size={28} />
              <h2 className="mb-2 text-xl font-semibold">
                {title}
              </h2>
              <p className="text-zinc-400">{description}</p>
              <p className="mt-6 text-sm text-amber-300">
                Open →
              </p>
            </Link>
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
