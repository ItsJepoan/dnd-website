import { useEffect, useState, type FormEvent } from "react";
import { Avatar } from "./Avatar";
import { refreshParty } from "./social";
import { Camera, UserRound, KeyRound, Monitor, Smartphone } from "lucide-react";
import { authClient } from "./auth-client";

type Session = typeof authClient.$Infer.Session;

function ProfileForm({user,profile}:{user:Session["user"];profile?:{bio:string;pronouns:string}}){
  const {refetch}=authClient.useSession();
  const [bio,setBio]=useState<string>();
  const [pronouns,setPronouns]=useState<string>();
  const [name,rename]=useState(user.name);
  const [image,setImage]=useState(user.image??null);
  const [busy,wait]=useState(false);
  const [error,fail]=useState("");
  const [saved,mark]=useState(false);

  async function upload(file:File){
    fail("");mark(false);
    if(file.size>10000000)return fail("Choose an image smaller than 10 MB.");
    wait(true);
    try{
      const bitmap=await createImageBitmap(file);
      const canvas=document.createElement("canvas");
      canvas.width=canvas.height=192;
      const side=Math.min(bitmap.width,bitmap.height);
      canvas.getContext("2d")!.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,192,192);
      bitmap.close();
      setImage(canvas.toDataURL("image/jpeg",.85));
    }catch{fail("Choose a valid JPEG, PNG or WebP picture.")}
    finally{wait(false)}
  }

  async function save(e:FormEvent){
    e.preventDefault();
    if(busy)return;
    wait(true);fail("");mark(false);
    try{
      const response=await fetch("/api/social/action",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({type:"profile",name,image,bio,pronouns})});
      if(!response.ok)return fail((await response.json()).error||"Couldn’t update your profile.");
      rename(name.trim());mark(true);refreshParty();await refetch();
    }catch{fail("Couldn’t refresh your profile. Check your connection.")}
    finally{wait(false)}
  }

  return <form className="settings-card mt-7" onSubmit={save}>
    <h2><UserRound size={20}/>Player profile</h2>
    <p className="text-sm text-zinc-400">Friends see your name and picture. Use your player name for friend requests.</p>
    <fieldset disabled={busy} className="profile-controls">
      <Avatar person={{name,image}} size={76}/>
      <div>
        <label className="photo-upload"><Camera size={17}/> Choose picture
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{
            const file=e.target.files?.[0];e.target.value="";if(file)void upload(file);
          }}/>
        </label>
        {image&&<button type="button" className="block text-sm" onClick={()=>{setImage(null);mark(false);fail("")}}>Remove picture</button>}
      </div>
      <label className="min-w-0 grow">Player name<input value={name} onChange={e=>{rename(e.target.value);mark(false);fail("")}} required maxLength={100}/></label>
      <label className="grow">Pronouns (optional)<input value={pronouns??profile?.pronouns??""} maxLength={50} onChange={e=>{setPronouns(e.target.value);mark(false)}}/></label>
      <label className="w-full">About me (optional) <span className="text-sm text-zinc-400">Visible to friends, along with your pronouns</span>
        <textarea rows={3} maxLength={400} value={bio??profile?.bio??""} onChange={e=>{setBio(e.target.value);mark(false)}}/></label>
      <button disabled={!name.trim()} className="action">Save profile</button>
    </fieldset>
    {error&&<p role="alert" className="text-red-300">{error}</p>}
    {saved&&<p role="status" className="text-emerald-300">Profile saved.</p>}
  </form>;
}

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

export default function Settings({ session,profile }: { session: Session;profile?:{bio:string;pronouns:string} }) {
  const required = !!session.user.mustChangePassword;
  const [changed] = useState(() => sessionStorage.getItem("passwordChanged") === "yes");
  useEffect(() => { sessionStorage.removeItem("passwordChanged"); }, []);
  return (
    <main className="preferences mx-auto max-w-5xl px-4 py-10">
      <small className="eyebrow">Player preferences</small><h1 className="font-serif text-4xl">Account settings</h1>
      <p className="mt-2 break-all text-zinc-400">{session.user.email}</p>
      {required ? <p className="mt-5 text-amber-200">Replace your temporary password to continue.</p>
        : changed &&
          <p role="status" className="mt-5 text-emerald-300">Password updated. Other devices have been signed out.</p>}
      {!required&&<ProfileForm user={session.user} profile={profile}/>}
      <div className="mt-7 grid items-start gap-6 md:grid-cols-2">
        <PasswordForm required={required} />
        {!required && <Devices current={session.session.id} />}
      </div>
    </main>
  );
}
