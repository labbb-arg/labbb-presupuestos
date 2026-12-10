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
    paymentTerms: '',
    notes: '¡Gracias por considerar este presupuesto!',
    terms:
      'Este presupuesto es válido hasta la fecha indicada. Los cambios en el alcance pueden requerir un nuevo presupuesto.',
    deliveryTerms: '',
  },
};

export function parseBackup(text: string): Database {
  if (text.length > 15000000) throw new Error('El respaldo es demasiado grande. El máximo es 15 MB.');
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('Respaldo inválido: el archivo no contiene JSON válido.'); }
  const result = databaseSchema.safeParse(raw);
  if (!result.success)
    throw new Error('Respaldo inválido: el formato o los datos no son compatibles.');
  return result.data;
}
export function readData(): Database {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? parseBackup(raw) : structuredClone(defaultData);
}
export function saveData(data: Database, expectedRevision: number, recover = false, expectedRaw?: string | null): Database {
  if (expectedRaw !== undefined && localStorage.getItem(STORAGE_KEY) !== expectedRaw)
    throw new Error('Los datos cambiaron en otra pestaña. Recargá antes de guardar para evitar sobrescribirlos.');
  if (!recover && readData().revision !== expectedRevision)
    throw new Error('Los datos cambiaron en otra pestaña. Recargá antes de guardar para evitar sobrescribirlos.');
  const parsed = databaseSchema.parse({ ...data, revision: expectedRevision + 1 });
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    throw new Error(
      'No se pudo guardar. El almacenamiento está lleno o no está disponible. Exportá un respaldo antes de reducir el tamaño del logo o eliminar presupuestos antiguos.',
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
