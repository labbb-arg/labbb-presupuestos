import { useRef, useState } from 'react';
import { Download, Upload, DatabaseBackup } from 'lucide-react';
import { useStore } from '../store';
import { downloadText, parseBackup, STORAGE_KEY } from '../lib/storage';
import { today } from '../lib/quotations';
import type { Database } from '../types';
import { Modal } from './ui';
import { planQuotationImport, type ImportChoices } from '../lib/importQuotations';

export function DataTools({ onImported }: { onImported: () => void }) {
  const { data, commit, storageError, notify } = useStore();
  const input = useRef<HTMLInputElement>(null);
  const mergeInput = useRef<HTMLInputElement>(null);
  const [mergeSource, setMergeSource] = useState<Database | null>(null);
  const [choices, setChoices] = useState<ImportChoices>({});
  const [mergeRevision, setMergeRevision] = useState<number | null>(null);
  const [mergeAcknowledged, setMergeAcknowledged] = useState(false);
  let plan: ReturnType<typeof planQuotationImport> | undefined;
  let planError = '';
  if (mergeSource) {
    try { plan = planQuotationImport(data, mergeSource, choices); }
    catch (e) { planError = e instanceof Error ? e.message : 'No se pueden combinar estos presupuestos.'; }
  }
  async function readMerge(file?: File) {
    setError(''); setMergeSource(null); setChoices({}); setMergeAcknowledged(false);
    if (!file) return;
    try {
      if (file.size > 15000000) throw new Error('La copia es demasiado grande. El máximo es 15 MB.');
      setMergeRevision(data.revision);
      setMergeSource(parseBackup(await file.text()));
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo leer la copia.'); }
    finally { if (mergeInput.current) mergeInput.current.value = ''; }
  }
  const [pending, setPending] = useState<Database | null>(null);
  const [error, setError] = useState('');
  const [restoreAcknowledged, setRestoreAcknowledged] = useState(false);
  const [restoreBackupError, setRestoreBackupError] = useState('');
  function downloadCurrent() {
    const original = storageError ? localStorage.getItem(STORAGE_KEY) : JSON.stringify(data, null, 2);
    if (!original) throw new Error('No hay datos originales disponibles para descargar.');
    downloadText(original, `labbb-presupuestos-${today()}.backup.json`);
  }
  async function readFile(file?: File) {
    setError('');
    setPending(null);
    setRestoreAcknowledged(false);
    setRestoreBackupError('');
    if (!file) return;
    try {
      if (file.size > 15000000) throw new Error('El respaldo es demasiado grande. El máximo es 15 MB.');
      setPending(parseBackup(await file.text()));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo leer este respaldo.');
    }
    if (input.current) input.current.value = '';
  }
  return (
    <section className="panel form-section" id="data">
      <div className="section-heading">
        <h2>
          <DatabaseBackup size={20} />
          Datos y respaldos
        </h2>
      </div>
      <div className="backup-content">
        <p>
          Tus datos se guardan únicamente en este navegador y perfil. No se sincronizan entre dispositivos. Si borrás los datos del navegador, usás navegación privada o perdés acceso al dispositivo, podrías perder tus presupuestos. Labbb no puede recuperarlos sin una copia de seguridad que conserves. El archivo incluye presupuestos, clientes, cobros registrados, datos del negocio, logo y preferencias.
        </p>
        <div className="backup-buttons">
          <button
            type="button"
            className="btn"
            onClick={() => {
              try {
                downloadCurrent();
                notify('Copia preparada. Revisá las descargas de tu dispositivo.');
              } catch {
                setError('El almacenamiento del navegador no está disponible.');
              }
            }}
          >
            <Download size={17} />
            {storageError ? 'Exportar datos originales' : 'Descargar copia de seguridad'}
          </button>
          <button type="button" className="btn" disabled={!!storageError} onClick={() => mergeInput.current?.click()}>
            <Upload size={17} /> Importar presupuestos
          </button>
          <input ref={mergeInput} aria-label="Seleccionar copia para importar presupuestos" className="sr-only" tabIndex={-1} type="file" accept="application/json,.json" onChange={e => void readMerge(e.target.files?.[0])} />
          <button type="button" className="btn" onClick={() => input.current?.click()}>
            <Upload size={17} />
            Restaurar copia de seguridad
          </button>
          <input
            ref={input}
            aria-label="Importar archivo de respaldo"
            className="sr-only"
            tabIndex={-1}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void readFile(e.target.files?.[0])}
          />
        </div>
        <small>
          Importar presupuestos agrega registros sin reemplazar la configuración del negocio. Restaurar una copia completa reemplaza los datos actuales después de confirmar. Las copias no están cifradas: guardalas en un lugar seguro y no las compartas con personas no autorizadas.
        </small>
        {error && (
          <p className="alert alert-error" role="alert">
            {error}
          </p>
        )}
      </div>
      {mergeSource && (
        <Modal title="Importar presupuestos" onClose={() => setMergeSource(null)}>
          <p>Se conservará la configuración actual de tu negocio. Cada presupuesto conserva sus datos comerciales y cobros de la versión elegida.</p>
          {planError && <p role="alert">{planError}</p>}
          {plan && <>
            <p>Nuevos: {plan.added}. Idénticos: {plan.identical}. Conflictos: {plan.conflicts.length}. Total final: {plan.data.quotations.length}.</p>
            {plan.conflicts.map(c => <fieldset key={c.incoming.id}>
              <legend>Presupuesto {c.local.number} — versiones diferentes</legend>
              <label><input type="radio" name={'conflict-'+c.incoming.id} checked={choices[c.incoming.id] === 'keep'} onChange={() => { setChoices(old => ({...old, [c.incoming.id]:'keep'})); setMergeAcknowledged(false); }} /> Conservar actual: {c.local.customer.name} · {c.local.updatedAt} · {c.local.items.length} ítems · {(c.local.receivedPayments ?? []).length} cobros</label>
              <label><input type="radio" name={'conflict-'+c.incoming.id} checked={choices[c.incoming.id] === 'incoming'} onChange={() => { setChoices(old => ({...old, [c.incoming.id]:'incoming'})); setMergeAcknowledged(false); }} /> Usar archivo: {c.incoming.customer.name} · {c.incoming.updatedAt} · {c.incoming.items.length} ítems · {(c.incoming.receivedPayments ?? []).length} cobros</label>
            </fieldset>)}
            {plan.renumbered.length > 0 && <div><p>Estos números se ajustarán para conservar ambos presupuestos:</p><ul>{plan.renumbered.map(n => <li key={n.id}>{n.original} → {n.assigned}</li>)}</ul></div>}
            {(plan.replaced > 0 || plan.renumbered.length > 0) && <label><input type="checkbox" checked={mergeAcknowledged} onChange={e => setMergeAcknowledged(e.target.checked)} /> Confirmo los reemplazos de versiones y cambios de numeración indicados. Las versiones reemplazadas no se fusionan.</label>}
          </>}
          {mergeRevision !== data.revision && <p role="alert">Los datos cambiaron. Cerrá esta ventana y volvé a seleccionar el archivo.</p>}
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setMergeSource(null)}>Cancelar</button>
            <button type="button" className="btn btn-primary" disabled={!plan || !!plan.unresolved.length || mergeRevision !== data.revision || ((plan.replaced > 0 || plan.renumbered.length > 0) && !mergeAcknowledged)} onClick={() => {
              if (!plan || plan.unresolved.length || mergeRevision !== data.revision || ((plan.replaced > 0 || plan.renumbered.length > 0) && !mergeAcknowledged)) return;
              if (commit(plan.data)) { setMergeSource(null); onImported(); notify('Importación de presupuestos completada.'); }
            }}>Confirmar importación</button>
          </div>
        </Modal>
      )}
      {pending && (
        <Modal title="¿Reemplazar los datos locales?" onClose={() => setPending(null)}>
          <p>
            Este respaldo contiene <strong>{pending.quotations.length} {pending.quotations.length === 1 ? 'presupuesto' : 'presupuestos'}</strong>. La importación reemplazará tus <strong>{data.quotations.length} {data.quotations.length === 1 ? 'presupuesto actual' : 'presupuestos actuales'}</strong>, los datos del negocio y las preferencias. También se perderán los cambios de configuración sin guardar.
          </p>
          <p>Descargá primero una copia de tus datos actuales si querés conservarlos.</p>
          <button type="button" className="btn" onClick={() => {
            setRestoreBackupError('');
            try { downloadCurrent(); notify('Copia preparada. Verificá que esté en tus descargas antes de continuar.'); }
            catch (e) { setRestoreBackupError(e instanceof Error ? e.message : 'No se pudo preparar la copia.'); }
          }}><Download size={17} /> Descargar datos actuales antes de restaurar</button>
          {restoreBackupError && <p role="alert">{restoreBackupError}</p>}
          <label><input type="checkbox" checked={restoreAcknowledged} onChange={e => setRestoreAcknowledged(e.target.checked)} /> Entiendo que la restauración reemplaza los datos actuales y que puedo perderlos si no guardé una copia.</label>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setPending(null)}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!restoreAcknowledged}
              onClick={() => {
                if (!restoreAcknowledged) return;
                if (commit(pending, !!storageError)) {
                  setPending(null);
                  onImported();
                  notify('Respaldo importado correctamente.');
                }
              }}
            >
              Reemplazar e importar
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
