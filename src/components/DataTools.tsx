import { useRef, useState } from 'react';
import { Download, Upload, DatabaseBackup } from 'lucide-react';
import { useStore } from '../store';
import { downloadText, parseBackup, STORAGE_KEY } from '../lib/storage';
import { today } from '../lib/quotations';
import type { Database } from '../types';
import { Modal } from './ui';

export function DataTools({ onImported }: { onImported: () => void }) {
  const { data, commit, storageError, notify } = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Database | null>(null);
  const [error, setError] = useState('');
  async function readFile(file?: File) {
    setError('');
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
          Tus datos se guardan en este navegador. Exportá un respaldo antes de borrar los datos del navegador o cambiar de dispositivo. El archivo contiene tus presupuestos, datos del negocio, logo y preferencias.
        </p>
        <div className="backup-buttons">
          <button
            type="button"
            className="btn"
            onClick={() => {
              try {
                downloadText(
                  storageError
                    ? localStorage.getItem(STORAGE_KEY) || '{}'
                    : JSON.stringify(data, null, 2),
                  `quotations-${today()}.backup.json`,
                );
                notify('Respaldo descargado.');
              } catch {
                setError('El almacenamiento del navegador no está disponible.');
              }
            }}
          >
            <Download size={17} />
            {storageError ? 'Exportar datos originales' : 'Exportar respaldo'}
          </button>
          <button type="button" className="btn" onClick={() => input.current?.click()}>
            <Upload size={17} />
            Importar respaldo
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
          La importación reemplaza los datos actuales después de confirmar. Los respaldos no están cifrados: guardalos en un lugar seguro.
        </small>
        {error && (
          <p className="alert alert-error" role="alert">
            {error}
          </p>
        )}
      </div>
      {pending && (
        <Modal title="¿Reemplazar los datos locales?" onClose={() => setPending(null)}>
          <p>
            Este respaldo contiene <strong>{pending.quotations.length} presupuestos</strong>. La importación reemplazará tus <strong>{data.quotations.length} presupuestos actuales</strong>, los datos del negocio y las preferencias. También se perderán los cambios de configuración sin guardar.
          </p>
          <p>Exportá primero tus datos actuales si querés conservarlos.</p>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setPending(null)}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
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
