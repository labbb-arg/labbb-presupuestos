import { databaseSchema, type Database } from '../types';

export const STORAGE_KEY = 'quotation-manager:v1';
export const defaultData: Database = {
  version: 1,
  revision: 0,
  quotations: [],
  counters: {},
  business: { name: '', email: '', phone: '', address: '', website: '', logo: '' },
  preferences: {
    currency: 'ARS',
    taxRate: 0,
    template: 'modern',
    paymentTerms: 'Payment is due within 30 days of acceptance.',
    notes: 'Thank you for considering this quotation.',
    terms:
      'This quotation is valid until the date shown. Changes to the scope may require a revised quotation.',
    deliveryTerms: 'Delivery or service dates will be agreed upon acceptance.',
  },
};

export function parseBackup(text: string): Database {
  if (text.length > 15000000) throw new Error('The backup is too large. The maximum is 15 MB.');
  const result = databaseSchema.safeParse(JSON.parse(text));
  if (!result.success)
    throw new Error(`Invalid backup: ${result.error.issues[0]?.message || 'unsupported format'}`);
  return result.data;
}
export function readData(): Database {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? parseBackup(raw) : structuredClone(defaultData);
}
export function saveData(data: Database, expectedRevision: number, recover = false): Database {
  if (!recover && readData().revision !== expectedRevision)
    throw new Error('Data changed in another tab. Reload before saving to avoid overwriting it.');
  const parsed = databaseSchema.parse({ ...data, revision: expectedRevision + 1 });
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    throw new Error(
      'Could not save. Browser storage is full or unavailable. Export a backup and reduce logo size or old quotations.',
    );
  }
  return parsed;
}
export function downloadText(content: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
