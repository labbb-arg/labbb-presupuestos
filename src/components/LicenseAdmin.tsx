import { useState, type FormEvent } from 'react';

type License = { id: string; paymentReference: string; status: 'pending' | 'activated' | 'expired' | 'revoked'; activationExpires: number; redeemedAt: number | null; revokedAt: number | null };
const labels = { pending: 'Pendiente', activated: 'Activada', expired: 'Código vencido', revoked: 'Revocada' };
const PAGE_SIZE = 50;
type BackupOverview = { configured: false } | { configured: true; backup: { confirmedAt: number | null; pending: number; criticalPending: number }; budget: { attempts: number; maxAttempts: number; uploadBytes: number; maxUploadBytes: number; readBytes: number; maxReadBytes: number }; alerts: { code: string; level: number }[] };
const alertLabels: Record<string,string> = { backup_budget:'Consumo de respaldos', backup_failure:'Error de respaldo', critical_backup_delayed:'Operaciones críticas pendientes', backup_stale:'Respaldo externo desactualizado' };
export function LicenseAdmin() {
  const [backup, setBackup] = useState<BackupOverview | null>(null);
  const [secret, setSecret] = useState('');
  const [authenticated, setAuthenticated] = useState(false);
  const [reference, setReference] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [licenses, setLicenses] = useState<License[]>([]);
  const [offset, setOffset] = useState(0);
  const [issued, setIssued] = useState<{ id: string; activationCode: string } | null>(null);
  const [deliveryKind, setDeliveryKind] = useState<'purchase' | 'recovery'>('purchase');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [revoke, setRevoke] = useState<License | null>(null);
  const [recover, setRecover] = useState<License | null>(null);
  const [verifiedBuyer, setVerifiedBuyer] = useState(false);
  async function call(path: string, body: object) {
    const response = await fetch('/api/admin/' + path, {
      method: 'POST', cache: 'no-store', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + secret },
      body: JSON.stringify(body),
    });
    if (response.status === 401) {
      setBackup(null); setAuthenticated(false); setSecret(''); setLicenses([]); setIssued(null); setRecover(null); setVerifiedBuyer(false); setRevoke(null);
      throw new Error('Acceso administrativo no autorizado.');
    }
    if (response.status === 429) throw new Error('Demasiadas solicitudes. Intentá más tarde.');
    if (response.status === 409 && path === 'issue') throw new Error('Esta referencia de pago ya tiene una licencia. Consultá el listado y, si corresponde, recuperá el acceso del comprador original. No generes otra compra.');
    if (!response.ok) throw new Error('No se pudo completar la operación. Revisá los datos y consultá las licencias antes de reintentar.');
    return response.json();
  }
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setNotice('');
    try { await action(); } catch (error) { setNotice(error instanceof Error ? error.message : 'Operación no disponible.'); }
    finally { setBusy(false); }
  }
  async function load(page = 0) {
    const data = await call('list', { limit: PAGE_SIZE, offset: page });
    if (!Array.isArray(data.licenses)) throw new Error('Respuesta administrativa inválida.');
    setLicenses(data.licenses); setOffset(page); setAuthenticated(true);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!confirmed || !/^[A-Za-z0-9_-]{1,100}$/.test(reference.trim()) || issued || recover || revoke) return;
    void run(async () => {
      const result = await call('issue', { paymentReference: reference.trim() });
      setDeliveryKind('purchase'); setIssued(result); setReference(''); setConfirmed(false);
      setNotice('Licencia generada. Copiá el código antes de cerrar esta pantalla.');
      await load();
    });
  }
  function logout() {
    setBackup(null); setAuthenticated(false); setSecret(''); setLicenses([]); setIssued(null);
    setReference(''); setConfirmed(false); setNotice(''); setRevoke(null); setRecover(null); setVerifiedBuyer(false); setOffset(0);
  }
  const delivery = issued ? (deliveryKind === 'purchase' ? '¡Gracias por tu compra! ' : 'Te enviamos tu nuevo código para recuperar el acceso. ') + 'Ingresá a Labbb Presupuestos en ' + location.origin + '/ y activá tu producto con este código: ' + issued.activationCode + '. No compartas el código con otras personas.' : '';
  return <main className="fatal-error">
    <h1>Labbb · Administración de licencias</h1>
    <p>Entorno administrativo experimental. No verifica pagos automáticamente.</p>
    <p>Antes de generar una licencia, comprobá el ingreso efectivo en tu cuenta de cobros, el importe acordado, la moneda y que la operación corresponda a este producto. No aceptes capturas de pantalla como única evidencia.</p>
    {!authenticated ? <form onSubmit={event => { event.preventDefault(); void run(() => load()); }}>
      <label htmlFor="admin-key">Credencial administrativa</label>
      <input id="admin-key" type="password" autoComplete="off" required value={secret} onChange={event => setSecret(event.target.value)} disabled={busy} />
      <button className="btn btn-primary" disabled={busy}>Ingresar</button>
    </form> : <>
      <button className="btn" disabled={busy || Boolean(issued)} onClick={logout}>Cerrar administración</button>
      <section aria-label="Estado de respaldos">
        <h2>Protección de registros comerciales</h2>
        <button className="btn" disabled={busy} onClick={() => void run(async () => { setBackup(null); setBackup(await call('backup-status', {})); })}>Consultar respaldos</button>
        {!backup ? <p>Consultá el estado actual del servidor.</p> : !backup.configured ? <p role="status">Almacenamiento externo todavía no configurado. No hay protección externa confirmada.</p> : <>
          <p>Último respaldo externo confirmado: {backup.backup.confirmedAt === null ? 'Ninguno' : new Date(backup.backup.confirmedAt).toLocaleString('es-AR')}</p>
          <p>Operaciones pendientes: {backup.backup.pending}. Críticas: {backup.backup.criticalPending}.</p>
          <p>Consumo reservado mensual: {Math.round(100*Math.max(backup.budget.attempts/backup.budget.maxAttempts,backup.budget.uploadBytes/backup.budget.maxUploadBytes,backup.budget.readBytes/backup.budget.maxReadBytes))}% del límite interno.</p>
          {backup.alerts.length ? <ul>{backup.alerts.map(alert => <li key={alert.code}>{alertLabels[alert.code] || 'Revisar estado de respaldo'} — nivel {alert.level}</li>)}</ul> : <p>Sin alertas registradas al momento de la consulta.</p>}
          <p>Esta consulta no garantiza que las operaciones posteriores estén respaldadas. El límite interno no es un tope de facturación.</p>
        </>}
      </section>
      <h2>Registrar compra verificada</h2>
      <form onSubmit={submit}>
        <label htmlFor="purchase-ref">Referencia de pago</label>
        <input id="purchase-ref" required maxLength={100} value={reference} onChange={event => setReference(event.target.value)} disabled={busy || Boolean(issued)} />
        <label><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} disabled={busy || Boolean(issued)} /> Confirmo que verifiqué el pago recibido.</label>
        <button className="btn btn-primary" disabled={busy || !confirmed || Boolean(issued) || Boolean(recover) || Boolean(revoke)}>Generar licencia</button>
      </form>
      {issued && <section>
        <h2>Entrega al comprador</h2>
        <p>El código se muestra una sola vez. No lo compartas fuera de la conversación con el comprador.</p>
        <textarea aria-label="Mensaje de entrega" readOnly value={delivery} rows={5} />
        <button className="btn" onClick={() => void run(async () => { await navigator.clipboard.writeText(delivery); setNotice('Mensaje copiado.'); })} disabled={busy}>Copiar mensaje</button>
        <button className="btn" disabled={busy} onClick={() => { if (window.confirm('¿Ya guardaste o entregaste el código? No volverá a mostrarse.')) setIssued(null); }}>Finalizar entrega</button>
      </section>}
      <h2>Licencias</h2>
      <button className="btn" disabled={busy} onClick={() => void run(() => load(offset))}>Actualizar</button>
      <table><thead><tr><th>Compra</th><th>Estado</th><th>Acción</th></tr></thead><tbody>
        {licenses.map(license => <tr key={license.id}><td>{license.paymentReference}</td><td>{labels[license.status]}</td><td>
          <button className="btn" disabled={busy || Boolean(issued) || Boolean(revoke) || Boolean(recover) || license.status === 'revoked'} onClick={() => { setRecover(license); setVerifiedBuyer(false); }}>Recuperar acceso</button>
          <button className="btn" disabled={busy || Boolean(issued) || Boolean(recover) || Boolean(revoke) || license.status === 'revoked'} onClick={() => setRevoke(license)}>Revocar</button>
        </td></tr>)}
      </tbody></table>
      <button className="btn" disabled={busy || offset === 0} onClick={() => void run(() => load(Math.max(0, offset - PAGE_SIZE)))}>Anterior</button>
      <button className="btn" disabled={busy || licenses.length < PAGE_SIZE} onClick={() => void run(() => load(offset + PAGE_SIZE))}>Siguiente</button>
      {recover && <section aria-label="Recuperación de licencia">
        <h2>Recuperar acceso</h2>
        <p>Compra {recover.paymentReference}. Se invalidarán el código anterior y todas sus sesiones. No se borrarán los presupuestos locales ni se generará una nueva compra.</p>
        <label><input type="checkbox" checked={verifiedBuyer} onChange={event => setVerifiedBuyer(event.target.checked)} disabled={busy} /> Confirmo que verifiqué al comprador original.</label>
        <button className="btn" disabled={busy} onClick={() => { setRecover(null); setVerifiedBuyer(false); }}>Cancelar recuperación</button>
        <button className="btn btn-primary" disabled={busy || !verifiedBuyer || Boolean(issued)} onClick={() => void run(async () => {
          const result = await call('recover', { id: recover.id, verifiedOriginalBuyer: true });
          setDeliveryKind('recovery'); setIssued(result); setRecover(null); setVerifiedBuyer(false);
          setNotice('Nuevo código generado. Entregalo únicamente al comprador verificado.');
          await load(offset);
        })}>Confirmar recuperación</button>
      </section>}
      {revoke && <section role="alert">
        <p>¿Revocar el acceso de la compra {revoke.paymentReference}? Esta acción impide nuevas verificaciones de sesión.</p>
        <button className="btn" disabled={busy} onClick={() => setRevoke(null)}>Cancelar</button>
        <button className="btn" disabled={busy} onClick={() => void run(async () => { await call('revoke', { id: revoke.id }); setRevoke(null); await load(offset); })}>Confirmar revocación</button>
      </section>}
    </>}
    {notice && <p role="status">{notice}</p>}
  </main>;
}
