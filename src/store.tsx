import { createContext, useContext, useState, useEffect, useRef, type ReactNode } from 'react';
import type { Database, Quotation } from './types';
import { defaultData, readData, saveData, STORAGE_KEY } from './lib/storage';
import { inDays, nextNumber, today, withSavedQuotation } from './lib/quotations';

type AppState = {
  data: Database;
  storageError: string;
  notice: string;
  notify: (message: string) => void;
  commit: (next: Database, recovery?: boolean) => boolean;
  saveQuote: (quote: Quotation) => boolean;
  duplicate: (quote: Quotation) => string | undefined;
};
const AppContext = createContext<AppState | null>(null);
export function StoreProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(() => {
    let raw: string | null | undefined;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
      return { data: readData(), error: '', raw };
    } catch {
      return {
        data: structuredClone(defaultData),
        raw,
        error:
          'No se pudieron leer los datos guardados. No se sobrescribieron los datos originales. Exportalos para intentar recuperarlos o importá un respaldo válido desde Configuración.',
      };
    }
  });
  const rawSnapshot = useRef(initial.raw);
  const [data, setData] = useState(initial.data);
  const [storageError, setStorageError] = useState(initial.error);
  const [notice, notify] = useState('');
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => notify(''), 7000);
      return () => clearTimeout(id);
    }
  }, [notice]);
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null)
        notify('Los datos cambiaron en otra pestaña. Recargá esta página antes de guardar.');
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, []);
  function commit(next: Database, recovery = false) {
    if (storageError && !recovery) {
      notify('Primero resolvé el problema de datos guardados desde Configuración.');
      return false;
    }
    try {
      if (rawSnapshot.current === undefined) throw new Error('No se pudo verificar el almacenamiento original. Recargá antes de continuar.');
      const saved = saveData(next, data.revision, recovery, rawSnapshot.current);
      rawSnapshot.current = JSON.stringify(saved);
      setData(saved);
      setStorageError('');
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : 'No se pudieron guardar los cambios.');
      return false;
    }
  }
  function saveQuote(quote: Quotation) {
    return commit(withSavedQuotation(data, quote));
  }
  function duplicate(quote: Quotation) {
    const copy: Quotation = {
      ...structuredClone(quote),
      id: crypto.randomUUID(),
      number: nextNumber(data),
      status: 'Draft',
      receivedPayments: undefined,
      date: today(),
      validUntil: inDays(30),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    copy.items = copy.items.map((item) => ({ ...item, id: crypto.randomUUID() }));
    if (saveQuote(copy)) {
      notify('Presupuesto duplicado como nuevo borrador.');
      return copy.id;
    }
  }
  return (
    <AppContext.Provider
      value={{ data, storageError, notice, notify, commit, saveQuote, duplicate }}
    >
      {children}
    </AppContext.Provider>
  );
}
export function useStore() {
  const value = useContext(AppContext);
  if (!value) throw new Error('Missing quotation store.');
  return value;
}
