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
      if (file.size > 15000000) throw new Error('The backup is too large. The maximum is 15 MB.');
      setPending(parseBackup(await file.text()));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read this backup.');
    }
    if (input.current) input.current.value = '';
  }
  return (
    <section className="panel form-section" id="data">
      <div className="section-heading">
        <h2>
          <DatabaseBackup size={20} />
          Data & backups
        </h2>
      </div>
      <div className="backup-content">
        <p>
          Your data lives in this browser. Export a backup before clearing browser data or switching
          devices. The backup contains your quotations, business details, logo, and preferences.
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
                notify('Backup downloaded.');
              } catch {
                setError('Browser storage is unavailable.');
              }
            }}
          >
            <Download size={17} />
            {storageError ? 'Export original data' : 'Export Data'}
          </button>
          <button type="button" className="btn" onClick={() => input.current?.click()}>
            <Upload size={17} />
            Import Data
          </button>
          <input
            ref={input}
            aria-label="Import backup file"
            className="sr-only"
            tabIndex={-1}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void readFile(e.target.files?.[0])}
          />
        </div>
        <small>
          Imports replace the current workspace after confirmation. Keep backups in a safe place.
        </small>
        {error && (
          <p className="alert alert-error" role="alert">
            {error}
          </p>
        )}
      </div>
      {pending && (
        <Modal title="Replace local data?" onClose={() => setPending(null)}>
          <p>
            This backup contains <strong>{pending.quotations.length} quotations</strong>. Importing
            will replace your <strong>{data.quotations.length} current quotations</strong>, business
            settings, and preferences. Unsaved settings edits will also be replaced.
          </p>
          <p>Export your current data first if you want to keep it.</p>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setPending(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                if (commit(pending, !!storageError)) {
                  setPending(null);
                  onImported();
                  notify('Backup imported successfully.');
                }
              }}
            >
              Replace & import
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
