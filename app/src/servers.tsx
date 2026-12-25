// The window where people add, rename and remove their PRTG servers.
import { Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Settings } from './analysis.ts';
import { api, openServer, type Listed } from './data.ts';
import type { Part } from './sites.ts';
import { Button, when } from './ui.tsx';

/** The fields for one server. Used here and on the start page. */
export function ServerFields({ named, remember }: { named?: boolean; remember?: boolean }) {
  return (
    <>
      {named && <label className="block font-medium">Name<input name="name" maxLength={40} placeholder="Hamburg" className="field mt-1 block w-full font-normal" autoComplete="off" /></label>}
      <label className="block font-medium">PRTG address<input name="server" required className="field mt-1 block w-full font-normal" defaultValue={named ? '' : 'https://127.0.0.1'} placeholder="https://prtg.example.com" autoComplete="off" spellCheck={false} /></label>
      <label className="block font-medium">API key<input name="key" type="password" required className="field mt-1 block w-full font-normal" autoComplete="off" /></label>
      <label className="flex gap-3"><input name="remember" type="checkbox" defaultChecked={remember} className="mt-1 size-4 accent-ink" /><span>Remember the key on this PC. It is encrypted for your Windows account.</span></label>
      <label className="flex gap-3"><input name="trust" type="checkbox" defaultChecked={!named} className="mt-1 size-4 accent-ink" /><span>Accept the server's own certificate. Only for a PRTG on your own network.</span></label>
    </>
  );
}
export const readFields = (form: HTMLFormElement) => { const f = new FormData(form); return { name: f.get('name') ?? '', server: f.get('server'), key: f.get('key'), trust: !!f.get('trust'), remember: !!f.get('remember') }; };

export function Servers({ open, close, parts, add, rename, remove }: { open: boolean; close: () => void; parts: Part[]; add: (p: Part, s: Settings) => void; rename: (id: string, name: string) => void; remove: (id: string) => void }) {
  const box = useRef<HTMLDialogElement>(null), [text, setText] = useState(''), [busy, setBusy] = useState(false), [sure, ask] = useState<string | null>(null);
  useEffect(() => { const d = box.current!; if (open && !d.open) { setText(''); ask(null); d.showModal(); } else if (!open && d.open) d.close(); }, [open]);
  const fail = (e: unknown) => setText((e as Error).message);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const form = e.currentTarget; setBusy(true); setText('Connecting to PRTG');
    try { const s = await api<Listed>('connect', readFields(form)), r = await openServer(s, setText); add(r.part, r.settings); form.reset(); setText(`${s.name} was added.`); } catch (x) { fail(x); } finally { setBusy(false); }
  };
  const drop = async (p: Part) => { if (sure !== p.id) { ask(p.id); return; } try { await api('forget', { id: p.id }); remove(p.id); ask(null); setText(''); } catch (x) { fail(x); } };
  const name = async (p: Part, to: string) => { const n = to.trim(); if (!n || n === p.name) return; try { await api('rename', { id: p.id, name: n }); rename(p.id, n); } catch (x) { fail(x); } };
  return (
    <dialog ref={box} onClose={close} onClick={(e) => { if (e.target === box.current) close(); }} aria-label="PRTG servers" className="noprint m-auto max-h-[90vh] w-[min(620px,94vw)] overflow-y-auto rounded-xl border border-edge bg-pop p-0 text-ink shadow-2xl backdrop:bg-black/50">
      <div className="p-7 max-sm:p-5">
        <button type="button" aria-label="Close" onClick={close} className="float-right -mt-1 -mr-2 rounded-lg p-2 text-soft hover:bg-raised hover:text-ink"><X size={20} /></button>
        <h2 className="wide text-xl">Your PRTG servers</h2>
        <ul className="mt-4">{parts.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-3">
            <input aria-label={`Name of ${p.name}`} maxLength={40} defaultValue={p.name} onBlur={(e) => name(p, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} className="field w-44 py-1.5 font-semibold" />
            <span className="min-w-40 flex-1"><span className="block break-all">{p.url}</span><span className={`block text-sm ${p.error ? 'text-down' : 'text-soft'}`}>{p.error ?? `Read ${when(p.data.now)}`}</span></span>
            <button type="button" onClick={() => drop(p)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${sure === p.id ? 'bg-down text-bg' : 'text-soft hover:bg-raised hover:text-ink'}`}><Trash2 size={16} />{sure === p.id ? 'Really remove' : 'Remove'}</button>
          </li>))}</ul>
        <p className="mt-3 text-sm text-soft">Removing deletes the saved key. The history of that server stays in the data folder and is used again if you add it later.</p>
        <h3 className="wide mt-7 mb-3 text-base">Add a server</h3>
        <form onSubmit={submit} className="space-y-4"><ServerFields named remember={parts.some((p) => p.saved)} /><div className="flex flex-wrap items-center gap-4"><Button strong type="submit" disabled={busy}>Add server</Button><p role="status" className="min-w-0 flex-1 text-warn">{text}</p></div></form>
      </div>
    </dialog>
  );
}
