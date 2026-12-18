import { useEffect, useRef, useState, type FormEvent } from "react";
import { Search, UserPlus, X } from "lucide-react";
import { authClient } from "./auth-client";

const api = authClient.admin;
const size = 10;
type Member = Pick<typeof authClient.$Infer.Session.user, "id" | "name" | "email" | "role" | "banned"> & {dm:number};
type Action = "Edit account" | "Reset password" | "Revoke sessions" | "Enable account" | "Disable account";
type Task = { action: "Create account"; member?: never } | { action: Action; member: Member };

function AccountDialog({ task, close, saved }: {
  task: Task;
  close: () => void;
  saved: (message: string) => void;
}) {
  const { action, member } = task;
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const field = (name: string) => String(values.get(name) ?? "");
    const password = field("password");
    if (password !== field("confirm")) return setError("Passwords must match.");
    const role = field("role") === "admin" ? "admin" as const : "user" as const;
    const profile = { name: field("name").trim(), email: field("email").trim(), role };
    const target = { userId: member?.id ?? "" };
    setBusy(true);
    setError("");
    try {
      const result = await (() => {
        switch (action) {
          case "Create account": return api.createUser({ ...profile, password });
          case "Edit account": return api.updateUser({ ...target, data: profile });
          case "Reset password": return api.setUserPassword({ ...target, newPassword: password });
          case "Revoke sessions": return api.revokeUserSessions(target);
          case "Disable account": return api.banUser(target);
          case "Enable account": return api.unbanUser(target);
        }
      })();
      if (result.error) {
        const { status, code } = result.error;
        if (status === 401 || status === 403) await authClient.getSession();
        setError(status === 403 ? "You don’t have permission for this action."
          : code?.includes("EXISTS") ? "That email address is already in use."
          : "Couldn’t complete this action. Check the account details and try again.");
      } else {
        const messages = {
          "Create account": "Account created.",
          "Edit account": "Account updated.",
          "Reset password": "Password reset and sessions revoked.",
          "Revoke sessions": "All sessions revoked.",
          "Disable account": "Account disabled.",
          "Enable account": "Account enabled.",
        };
        saved(messages[action]);
      }
    } catch {
      setError("Connection failed. Refresh the list before trying again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="task" onCancel={event => {
      event.preventDefault();
      if (!busy) close();
    }}>
      <form onSubmit={submit}>
        <div className="flex items-center justify-between gap-3">
          <h2 id="task" className="font-serif text-3xl">{action}</h2>
          <button type="button" aria-label="Close" disabled={busy} onClick={close}><X /></button>
        </div>
        {member && <p className="mt-2 break-all text-zinc-400">{member.email}</p>}
        <fieldset disabled={busy} className="mt-5 grid min-w-0 gap-4">
          {(action === "Create account" || action === "Edit account") && <>
            <label>Name<input name="name" required maxLength={100} pattern=".*\S.*" defaultValue={member?.name} /></label>
            <label>Email address<input name="email" type="email" required maxLength={254} defaultValue={member?.email} /></label>
            <label>Role<select name="role" defaultValue={member?.role ?? "user"}>
              <option value="user">Player</option><option value="admin">Administrator</option>
            </select></label>
            <p>Administrators can manage other accounts. Changing an email or role ends existing sessions.</p>
          </>}
          {(action === "Create account" || action === "Reset password") && <>
            <label>New password<input type="password" autoComplete="new-password" name="password" minLength={12} maxLength={128} required /></label>
            <label>Confirm password<input type="password" autoComplete="new-password" name="confirm" minLength={12} maxLength={128} required /></label>
            <p>{member && "Verify the account owner’s identity first. All sessions will end. "}
              Use 12–128 characters. Send a unique temporary password through a private, trusted channel. The user must change it at sign-in.</p>
          </>}
          {action === "Disable account" && <p>This signs the player out and blocks login. Their account and data will be retained.</p>}
          {action === "Enable account" && <p>This restores access using the existing password and role.</p>}
          {action === "Revoke sessions" && <p>This signs the user out on every device. They can sign in again.</p>}
          {error && <div role="alert" className="text-red-300">{error}</div>}
          <div className="mt-2 flex flex-wrap justify-end gap-4">
            <button type="button" onClick={close}>Cancel</button>
            <button className="action" type="submit">{busy ? "Saving…" : action}</button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}

export default function Administration({ currentId }: { currentId: string }) {
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState("");
  const [field, setField] = useState<"name" | "email">("name");
  const [revision, refresh] = useState(0);
  const [result, setResult] = useState<{ users: Member[]; total: number }>();
  const [error, setError] = useState(false);
  const [message, setMessage] = useState("");
  const [task, setTask] = useState<Task>();

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ field, query: query.trim(), page: String(page) });
        const response = await fetch("/api/admin/accounts?" + params);
        if (!response.ok) throw new Error("Account list unavailable");
        const data = await response.json();
        if (active) setResult(data);
      } catch {
        if (active) setError(true);
      }
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [page, query, field, revision]);

  const [changing,change]=useState(false);
  async function toggleDM(member:Member){
    change(true);
    try{
      const response=await fetch("/api/social/action",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({type:"perk",user:member.id,enabled:!member.dm})});
      if(!response.ok)throw Error();
      refresh(n=>n+1);
      setMessage((member.dm?"Removed DM perk from ":"Granted DM perk to ")+member.name+".");
      window.dispatchEvent(new Event("party-update"));
    }catch{setMessage("Couldn’t update the DM perk. Refresh and retry.")}
    finally{change(false)}
  }

  function reload(next = 0) {
    setPage(next);
    setResult(undefined);
    setError(false);
    setMessage("");
    refresh(value => value + 1);
  }

  return (
    <main className="accounts mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div>
          <p className="text-xs uppercase tracking-[.2em] text-amber-400">Administration</p>
          <h1 className="mt-2 font-serif text-4xl">Accounts</h1>
        </div>
        <button className="action" onClick={() => setTask({ action: "Create account" })}><UserPlus size={17} />Create account</button>
      </div>
      <div className="mt-8 flex gap-2">
        <select aria-label="Search by" value={field} onChange={event => {
          setField(event.target.value === "email" ? "email" : "name"); reload();
        }}><option value="name">Name</option><option value="email">Email</option></select>
        <label className="relative min-w-0 flex-1">
          <Search size={17} className="absolute top-3.5 left-3 text-zinc-400" />
          <input type="search" maxLength={254} aria-label="Search accounts" placeholder="Search accounts" value={query}
            onChange={event => { setQuery(event.target.value); reload(); }} />
        </label>
      </div>
      {message && <p role="status" className="mt-5 text-emerald-300">{message}</p>}
      {error ? <p role="alert" className="my-8">Couldn’t load accounts. <button onClick={() => reload(page)}>Retry</button></p>
        : !result ? <p role="status" className="my-8">Loading accounts…</p> : <>
          <ul className="my-5 divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-900/70">
            {!result.users.length && <li className="p-6">No matching accounts.</li>}
            {result.users.map(member => (
              <li key={member.id} className="flex flex-wrap items-center gap-4 p-5">
                <div className="min-w-0 flex-1 basis-52 wrap-anywhere">
                  <strong>{member.name}</strong> {member.id === currentId && <span className="text-amber-300">· You</span>}
                  <p className="text-sm text-zinc-400">{member.email}</p>
                </div>
                <div className="w-32 text-sm">
                  {member.role === "admin" ? "Administrator" : "Player"}
                  <p className={member.banned ? "text-red-300" : "text-emerald-300"}>{member.banned ? "Disabled" : "Active"}</p>
                </div>
                <button className="text-sm text-amber-200 hover:underline" disabled={changing}
                  aria-label={(member.dm?"Remove DM perk from ":"Grant DM perk to ")+member.name}
                  onClick={()=>toggleDM(member)}>{member.dm?"Remove DM perk":"Grant DM perk"}</button>
                {member.id === currentId ? <span className="w-40 text-sm text-zinc-400">Your account</span> :
                  <select aria-label={"Actions for " + member.email} value="" onChange={event =>
                    setTask({ action: event.target.value as Action, member })}>
                    <option disabled value="">Manage</option>
                    <option>Edit account</option><option>Reset password</option><option>Revoke sessions</option>
                    <option>{member.banned ? "Enable account" : "Disable account"}</option>
                  </select>}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-4 text-sm">
            <span>{result.total ? page * size + 1 : 0}–{page * size + result.users.length} of {result.total}</span>
            <div className="flex gap-5">
              <button disabled={!page} onClick={() => reload(page - 1)}>Previous</button>
              <button disabled={(page + 1) * size >= result.total} onClick={() => reload(page + 1)}>Next</button>
            </div>
          </div>
        </>}
      <p className="mt-8 text-sm text-zinc-400">Disable accounts to remove access. Account history is retained. Another administrator must manage your account.</p>
      {task && <AccountDialog task={task} close={() => setTask(undefined)} saved={text => {
        setTask(undefined); reload(page); setMessage(text);
      }} />}
    </main>
  );
}
