import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Field } from './ui';
import { STORAGE_KEY, downloadText } from '../lib/storage';

type State = 'checking' | 'locked' | 'active' | 'unavailable';
async function request(path: string, body: object, signal?: AbortSignal) {
  return fetch('/api/' + path, {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  });
}
export function ActivationGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>('checking');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [backupNotice, setBackupNotice] = useState('');
  function exportLocalData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) { setBackupNotice('No hay datos guardados en este navegador.'); return; }
      downloadText(raw, 'labbb-presupuestos-datos-locales.backup.json');
      setBackupNotice('Copia preparada. Revisá las descargas y guardala en un lugar seguro.');
    } catch { setBackupNotice('No se pudo acceder a los datos locales. No borres los datos del navegador.'); }
  }
  useEffect(() => {
    const controller = new AbortController();
    request('session', {}, controller.signal).then(async response => {
      if (controller.signal.aborted) return;
      if (response.status === 401) setState('locked');
      else if (response.ok && (await response.json()).active === true) {
        if (!controller.signal.aborted) setState('active');
      } else setState('unavailable');
    }).catch(() => { if (!controller.signal.aborted) setState('unavailable'); });
    return () => controller.abort();
  }, [attempt]);
  async function activate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    const value = code.trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(value)) {
      setError('Revisá el código que recibiste de Labbb.');
      return;
    }
    setBusy(true);
    try {
      const response = await request('activate', { code: value });
      if (response.ok) {
        setCode('');
        setState('checking');
        setAttempt(n => n + 1);
      } else if (response.status === 429) {
        setError('Hay demasiados intentos. Probá nuevamente más tarde.');
      } else if (response.status === 401) {
        setError('El código no está disponible. Revisalo o contactá a Labbb para recuperar tu acceso.');
      } else setError('No pudimos completar la activación. Intentá nuevamente.');
    } catch {
      setError('No pudimos conectarnos. Revisá tu conexión e intentá nuevamente.');
    } finally { setBusy(false); }
  }
  if (state === 'active') return <>{children}</>;
  return <main className="fatal-error">
    <h1>Labbb Presupuestos</h1>
    {state === 'checking' ? <p role="status">Verificando tu acceso…</p> :
      state === 'unavailable' ? <>
        <p role="alert">No pudimos verificar tu acceso. Tus presupuestos no se borraron.</p>
        <button className="btn btn-primary" onClick={() => { setState('checking'); setAttempt(n => n + 1); }}>Reintentar</button>
      </> : <form onSubmit={activate}>
        <p>Ingresá el código de activación que recibiste después de tu compra.</p>
        <Field label="Código de activación">
          <input type="text" value={code} onChange={event => setCode(event.target.value)} required autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={128} disabled={busy} />
        </Field>
        {error && <p role="alert">{error}</p>}
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Activando…' : 'Activar producto'}</button>
        <p>Si ya activaste tu compra y necesitás recuperar el acceso, contactá a Labbb. No borres los datos de tu navegador.</p>
      </form>}
    {state !== 'checking' && <section>
      <h2>Tus datos locales</h2>
      <p>Podés descargar tus presupuestos guardados aunque no podamos verificar tu licencia. La copia incluye datos privados y no está cifrada.</p>
      <button type="button" className="btn" onClick={exportLocalData}>Descargar mis datos locales</button>
      {backupNotice && <p role="status">{backupNotice}</p>}
    </section>}
  </main>;
}
