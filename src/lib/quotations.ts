import type { Database, Item, Quotation, Status } from '../types';

export function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
export function inDays(days: number) {
  const date = new Date(`${today()}T12:00:00`);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function displayDate(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString('es-AR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
export function effectiveStatus(q: Quotation): Status {
  return q.status === 'Sent' && q.validUntil < today() ? 'Expired' : q.status;
}
export function nextNumber(data: Database) {
  const year = today().slice(0, 4);
  const existing = data.quotations.reduce((max, q) => {
    const match = q.number.match(new RegExp(`^QT-${year}-(\\d+)$`, 'i'));
    return match ? Math.max(max, Number(match[1])) : max;
  }, data.counters[year] || 0);
  return `QT-${year}-${String(existing + 1).padStart(3, '0')}`;
}
export function newItem(tax = 0): Item {
  return {
    id: crypto.randomUUID(),
    name: '',
    description: '',
    quantity: 1,
    unit: 'unidad',
    unitPrice: 0,
    discount: 0,
    tax,
  };
}
export function newQuotation(data: Database): Quotation {
  const { taxRate, ...defaults } = data.preferences;
  return {
    id: crypto.randomUUID(),
    number: nextNumber(data),
    date: today(),
    validUntil: inDays(30),
    status: 'Draft',
    customer: { name: '', email: '', address: '', contact: '' },
    items: [newItem(taxRate)],
    business: { ...data.business },
    ...defaults,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}
export function withSavedQuotation(data: Database, quote: Quotation): Database {
  const match = quote.number.match(/^QT-(\d{4})-(\d+)$/i);
  return {
    ...data,
    quotations: [...data.quotations.filter((q) => q.id !== quote.id), quote],
    counters: match
      ? { ...data.counters, [match[1]]: Math.max(data.counters[match[1]] || 0, Number(match[2])) }
      : data.counters,
  };
}
