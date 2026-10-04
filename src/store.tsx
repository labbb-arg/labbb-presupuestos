import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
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
    try {
      return { data: readData(), error: '' };
    } catch {
      return {
        data: structuredClone(defaultData),
        error:
          'Saved data could not be read. Your original data has been preserved. Export it for recovery or import a valid backup in Settings.',
      };
    }
  });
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
        notify('Data changed in another tab. Reload this page before saving.');
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, []);
  function commit(next: Database, recovery = false) {
    if (storageError && !recovery) {
      notify('Resolve the saved data issue in Settings first.');
      return false;
    }
    try {
      setData(saveData(next, data.revision, recovery));
      setStorageError('');
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save changes.');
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
      date: today(),
      validUntil: inDays(30),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    copy.items = copy.items.map((item) => ({ ...item, id: crypto.randomUUID() }));
    if (saveQuote(copy)) {
      notify('Quotation duplicated as a new draft.');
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
