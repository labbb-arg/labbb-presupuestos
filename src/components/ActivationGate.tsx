import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Field } from './ui';
import { STORAGE_KEY, downloadText } from '../lib/storage';
import { verifyOfflineGrant } from '../lib/offlineGrant';
const GRANT_KEY = 'labbb:offline-grant:v1';
const PUBLIC_KEY = import.meta.env.VITE_LABBB_OFFLINE_PUBLIC_KEY || '';
function clearGrant() { try { localStorage.removeItem(GRANT_KEY); } catch { /* storage unavailable */ } }
async function cachedGrant() {
  try { const grant = localStorage.getItem(GRANT_KEY); return grant && PUBLIC_KEY ? await verifyOfflineGrant(grant, PUBLIC_KEY, location.origin) : null; }
  catch { return null; }
}

type State = 'checking' | 'locked' | 'active' | 'offline' | 'unavailable';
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
  const [offlineExpires, setOfflineExpires] = useState<number | null>(null);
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
    let cancelled = false;
    async function fallback() {
      const expires = await cachedGrant();
      if (cancelled) return;
      setOfflineExpires(expires);
      setState(expires ? 'offline' : 'unavailable');
    }
    async function check() {
      let response: Response;
      try { response = await request('session', {}, controller.signal); }
      catch { if (!cancelled) await fallback(); return; }
      if (cancelled) return;
      if (response.status === 401 || response.status === 403) {
        clearGrant(); setOfflineExpires(null); setState('locked'); return;
      }
      if (response.status >= 500) { await fallback(); return; }
      if (!response.ok) { setState('unavailable'); return; }
      try {
        const data = await response.json();
        if (cancelled) return;
        if (data.active !== true) { clearGrant(); setState('unavailable'); return; }
        const expires = typeof data.offlineGrant === 'string' && PUBLIC_KEY
          ? await verifyOfflineGrant(data.offlineGrant, PUBLIC_KEY, location.origin) : null;
        if (cancelled) return;
        if (expires) { try { localStorage.setItem(GRANT_KEY, data.offlineGrant); } catch { /* online access remains available */ } }
        else clearGrant();
        setOfflineExpires(expires); setState('active');
      } catch { if (!cancelled) { clearGrant(); setState('unavailable'); } }
    }
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    void check().finally(() => window.clearTimeout(timeout));
    return () => { cancelled = true; window.clearTimeout(timeout); controller.abort(); };
  }, [attempt]);
  // Preserve the editor while a temporary connection is retried. Mid-edit
  // revocation/expiry handling requires a separate unsaved-change policy.
  useEffect(() => {
    if (state !== 'offline') return;
    const reconnect = () => setAttempt(n => n + 1);
    window.addEventListener('online', reconnect);
    return () => window.removeEventListener('online', reconnect);
  }, [state]);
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
  if (state === 'active' || state === 'offline') return <>
    {state === 'offline' && <aside role="status" className="alert">Sin conexión con Labbb. Permiso temporal hasta {offlineExpires ? new Date(offlineExpires).toLocaleString('es-AR') : ''}. <button type="button" className="btn" onClick={() => setAttempt(n => n + 1)}>Verificar conexión</button></aside>}
    {children}
  </>;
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
