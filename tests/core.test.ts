import { describe, expect, it, beforeEach } from 'vitest';
import { calculate, calculateAdvance, calculateReceived, fractionDigits, money } from '../src/lib/calculations';
import {
  newItem,
  newQuotation,
  nextNumber,
  today,
  withSavedQuotation,
  effectiveStatus,
} from '../src/lib/quotations';
import { defaultData, parseBackup, readData, saveData, STORAGE_KEY } from '../src/lib/storage';
import { MAX_UNIT_PRICE, maxPaymentAmount, quotationSchema } from '../src/types';
import { planQuotationImport } from '../src/lib/importQuotations';
import { quotationMessage, whatsappUrl } from '../src/lib/sharing';

const line = () => ({
  ...newItem(),
  name: 'Example Item',
  quantity: 3,
  unitPrice: 19.99,
  discount: 10,
  tax: 20,
});
const quote = () => ({
  ...newQuotation(structuredClone(defaultData)),
  customer: { name: 'Example Customer', email: 'customer@example.com', address: '', contact: '' },
  items: [line()],
});

describe('quotation calculations', () => {
  it('defaults to ARS and formats Argentine currency', () => {
    expect(defaultData.preferences.currency).toBe('ARS');
    expect(money(1234.56, 'ARS')).toContain('1.234,56');
  });
  it('accepts large prices and rejects prices above the shared limit', () => {
    const q = quote();
    const item = { ...line(), quantity: 2, unitPrice: MAX_UNIT_PRICE, discount: 10, tax: 0 };
    expect(quotationSchema.safeParse({ ...q, items: [item] }).success).toBe(true);
    expect(calculate([item], 'ARS').total).toBe(180_000_000);
    expect(quotationSchema.safeParse({ ...q, items: [{ ...item, unitPrice: MAX_UNIT_PRICE + 1 }] }).success).toBe(false);
  });
  it('rounds each line half up and taxes the discounted amount', () => {
    expect(calculate([line()])).toMatchObject({
      subtotal: 59.97,
      discount: 6,
      tax: 10.79,
      total: 64.76,
    });
  });
  it('sums rounded line totals without floating point drift', () => {
    expect(
      calculate([
        { ...line(), quantity: 1, unitPrice: 0.1, discount: 0, tax: 0 },
        { ...line(), quantity: 1, unitPrice: 0.2, discount: 0, tax: 0 },
      ]).total,
    ).toBe(0.3);
  });
  it('supports fractional quantities, full discounts, and zero prices', () => {
    expect(calculate([{ ...line(), quantity: 1.5, unitPrice: 100, discount: 100 }]).total).toBe(0);
    expect(
      calculate([{ ...line(), quantity: 1.5, unitPrice: 10, discount: 0, tax: 0 }]).total,
    ).toBe(15);
  });
  it('uses currency precision and supports custom currency codes', () => {
    expect(fractionDigits('JPY')).toBe(0);
    expect(fractionDigits('KWD')).toBe(3);
    expect(
      calculate([{ ...line(), quantity: 1, unitPrice: 1.005, tax: 0, discount: 0 }]).total,
    ).toBe(1.01);
    expect(money(12.5, 'CREDITS')).toBe('CREDITS 12.50');
  });
});
describe('numbers, statuses, and backup validation', () => {
  it('never reuses a deleted sequence number', () => {
    const data = withSavedQuotation(structuredClone(defaultData), quote());
    data.quotations = [];
    expect(nextNumber(data)).toBe(`QT-${today().slice(0, 4)}-002`);
  });
  it('continues numbering above an imported number even with stale counters', () => {
    const q = quote();
    q.number = `QT-${today().slice(0, 4)}-050`;
    expect(nextNumber({ ...defaultData, quotations: [q] })).toContain('-051');
  });
  it('expires only sent quotes and preserves accepted quotes', () => {
    const q = { ...quote(), validUntil: '2000-01-01' };
    expect(effectiveStatus({ ...q, status: 'Sent' })).toBe('Expired');
    expect(effectiveStatus({ ...q, status: 'Accepted' })).toBe('Accepted');
    expect(effectiveStatus({ ...q, status: 'Draft' })).toBe('Draft');
  });
  it('rejects invalid rates and inverted dates', () => {
    expect(quotationSchema.safeParse({ ...quote(), items: [{ ...line(), tax: -1 }] }).success).toBe(
      false,
    );
    expect(quotationSchema.safeParse({ ...quote(), validUntil: '2000-01-01' }).success).toBe(false);
  });
  it('round-trips backups and rejects unsupported versions and duplicates', () => {
    const data = withSavedQuotation(structuredClone(defaultData), quote());
    expect(parseBackup(JSON.stringify(data))).toEqual(data);
    expect(() => parseBackup(JSON.stringify({ ...data, version: 2 }))).toThrow('Respaldo inválido');
    expect(() =>
      parseBackup(
        JSON.stringify({ ...data, quotations: [data.quotations[0], data.quotations[0]] }),
      ),
    ).toThrow('Respaldo inválido');
  });
  it('rejects external logos and malformed JSON without changing data', () => {
    expect(() => parseBackup('{broken')).toThrow('el archivo no contiene JSON válido');
    expect(() =>
      parseBackup(
        JSON.stringify({
          ...defaultData,
          business: { ...defaultData.business, logo: 'https://example.com/logo.png' },
        }),
      ),
    ).toThrow('Respaldo inválido');
  });
});
describe('storage failure handling', () => {
  beforeEach(() => {
    const entries = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => entries.get(key) ?? null,
        setItem: (key: string, value: string) => entries.set(key, value),
      },
    });
  });
  it('persists quotes and rejects stale writes from another tab', () => {
    saveData(withSavedQuotation(readData(), quote()), 0);
    expect(readData().quotations).toHaveLength(1);
    expect(() => saveData(structuredClone(defaultData), 0)).toThrow('otra pestaña');
  });
  it('does not overwrite corrupt stored data', () => {
    localStorage.setItem(STORAGE_KEY, 'original broken data');
    expect(() => readData()).toThrow();
    expect(() => saveData(structuredClone(defaultData), 0)).toThrow();
    expect(localStorage.getItem(STORAGE_KEY)).toBe('original broken data');
  });
  it('reports full storage instead of pretending to save', () => {
    localStorage.setItem = () => {
      throw new Error('quota');
    };
    expect(() => saveData(structuredClone(defaultData), 0)).toThrow('almacenamiento está lleno');
  });
});

describe('requested advances', () => {
  it('calculates the advance after discounts and tax, rounding to currency precision', () => {
    expect(calculateAdvance([line()], 'ARS', 30)).toEqual({ advance: 19.43, balance: 45.33 });
  });
  it('supports zero and full advance and currencies without cents', () => {
    expect(calculateAdvance([line()], 'ARS', 0)).toEqual({ advance: 0, balance: 64.76 });
    expect(calculateAdvance([line()], 'ARS', 100)).toEqual({ advance: 64.76, balance: 0 });
    expect(calculateAdvance([{ ...line(), quantity: 1, unitPrice: 101, discount: 0, tax: 0 }], 'JPY', 50)).toEqual({ advance: 51, balance: 50 });
  });
  it('rejects invalid percentages and accepts legacy backups', () => {
    for (const percent of [-1, 101, NaN, Infinity]) {
      expect(() => calculateAdvance([line()], 'ARS', percent)).toThrow();
      expect(quotationSchema.safeParse({ ...quote(), advancePercent: percent }).success).toBe(false);
    }
    const old = withSavedQuotation(structuredClone(defaultData), quote());
    expect(parseBackup(JSON.stringify(old))).toEqual(old);
    const updated = withSavedQuotation(structuredClone(defaultData), { ...quote(), advancePercent: 30 });
    expect(parseBackup(JSON.stringify(updated))).toEqual(updated);
  });
});

describe('received payments', () => {
  it('separates received amounts, pending balances and excess', () => {
    expect(calculateReceived([line()], 'ARS', [{ amount: 10.1 }, { amount: 20.2 }])).toEqual({ received: 30.3, pending: 34.46, excess: 0 });
    expect(calculateReceived([line()], 'ARS', [{ amount: 64.76 }])).toEqual({ received: 64.76, pending: 0, excess: 0 });
    expect(calculateReceived([line()], 'ARS', [{ amount: 70 }])).toEqual({ received: 70, pending: 0, excess: 5.24 });
  });
  it('preserves payment records in backups and rejects duplicate or nonpositive payments', () => {
    const payment = { id: crypto.randomUUID(), amount: 30, date: today(), note: 'Seña' };
    const q = { ...quote(), receivedPayments: [payment] };
    const data = withSavedQuotation(structuredClone(defaultData), q);
    expect(parseBackup(JSON.stringify(data))).toEqual(data);
    expect(quotationSchema.safeParse({ ...q, receivedPayments: [payment, payment] }).success).toBe(false);
    expect(quotationSchema.safeParse({ ...q, receivedPayments: [{ ...payment, amount: 0 }] }).success).toBe(false);
  });
});

describe('customer-facing sharing', () => {
  it('includes total and requested advance but excludes private fields', () => {
    const q = { ...quote(), advancePercent: 30, receivedPayments: [{ id: crypto.randomUUID(), amount: 50, date: today(), note: 'PRIVATE_PAYMENT' }] };
    const message = quotationMessage(q);
    expect(message).toContain('64,76');
    expect(message).toContain('19,43');
    expect(message).toContain('45,33');
    expect(message).not.toContain('PRIVATE_PAYMENT');
    expect(message).not.toContain(q.customer.email);
  });
  it('encodes user text in a fixed HTTPS WhatsApp destination', () => {
    const message = 'Seña & saldo? #1\n$100';
    const url = new URL(whatsappUrl(message));
    expect(url.origin).toBe('https://wa.me');
    expect(url.searchParams.get('text')).toBe(message);
  });
});

describe('non-destructive quotation imports', () => {
  const db = (...quotations: ReturnType<typeof quote>[]) => ({ ...structuredClone(defaultData), quotations });
  it('adds new records and preserves local configuration and original objects', () => {
    const q = quote();
    const incoming = { ...quote(), number: 'OTHER-001' };
    const current = { ...db(q), business: { ...defaultData.business, name: 'Local' } };
    const source = { ...db(incoming), business: { ...defaultData.business, name: 'Remote' } };
    const result = planQuotationImport(current, source);
    expect(result.added).toBe(1);
    expect(result.data.quotations).toHaveLength(2);
    expect(result.data.business.name).toBe('Local');
    expect(current.quotations).toEqual([q]);
    expect(source.quotations).toEqual([incoming]);
  });
  it('skips an identical quote on repeated import', () => {
    const q = quote();
    const result = planQuotationImport(db(q), db(structuredClone(q)));
    expect(result.identical).toBe(1);
    expect(result.data.quotations).toEqual([q]);
  });
  it('requires an explicit choice for changed versions and retains selected payments', () => {
    const q = quote();
    const incoming = { ...q, notes: 'Changed', receivedPayments: [{ id: crypto.randomUUID(), amount: 30, date: today(), note: 'Seña' }] };
    expect(planQuotationImport(db(q), db(incoming)).unresolved).toHaveLength(1);
    expect(planQuotationImport(db(q), db(incoming), { [q.id]: 'keep' }).data.quotations[0]).toEqual(q);
    const result = planQuotationImport(db(q), db(incoming), { [q.id]: 'incoming' });
    expect(result.unresolved).toHaveLength(0);
    expect(result.data.quotations[0]).toEqual(incoming);
  });
  it('preserves local numbering and assigns unique alternatives without using reserved numbers', () => {
    const q = quote();
    const another = { ...quote(), number: q.number.toLowerCase() };
    const reserved = { ...quote(), number: another.number + '-IMP-1' };
    const result = planQuotationImport(db(q), db(another, reserved));
    expect(result.renumbered).toEqual([{ id: another.id, original: another.number, assigned: another.number + '-IMP-2' }]);
    expect(result.data.quotations.find(x => x.id === q.id)?.number).toBe(q.number);
    expect(new Set(result.data.quotations.map(x => x.number.toLowerCase())).size).toBe(3);
  });
  it('rejects imported numbers outside the supported sequence range', () => {
    const incoming = { ...quote(), number: 'QT-2026-999999999999999999999' };
    expect(() => planQuotationImport(db(), db(incoming))).toThrow('numeración importada');
  });
});

describe('payment validation consistency and legacy backup safety', () => {
  const payment = (amount: number, date = today()) => ({id: crypto.randomUUID(), amount, date, note: ''});
  it('rejects fractional amounts incompatible with the currency', () => {
    for (const [currency,amount] of [['ARS', 1.001], ['JPY', 1.5], ['KWD', 1.0001]] as const) {
      expect(quotationSchema.safeParse({...quote(), currency, receivedPayments:[payment(amount)]}).success).toBe(false);
    }
    expect(quotationSchema.safeParse({...quote(), currency:'KWD', receivedPayments:[payment(1.001)]}).success).toBe(true);
  });
  it('rejects future payment dates in imported backups', () => {
    const q = {...quote(), receivedPayments:[payment(20,'9999-12-31')]};
    expect(() => parseBackup(JSON.stringify(withSavedQuotation(structuredClone(defaultData),q)))).toThrow('Respaldo inválido');
  });
  it('enforces cumulative payment limits with decimal arithmetic', () => {
    const max = maxPaymentAmount('ARS');
    expect(max).toBe(1000000000000);
    expect(quotationSchema.safeParse({...quote(), receivedPayments:[payment(max-0.01),payment(0.01)]}).success).toBe(true);
    expect(quotationSchema.safeParse({...quote(), receivedPayments:[payment(max),payment(0.01)]}).success).toBe(false);
  });
  it('round-trips legacy records with absent or valid payment fields without mutation', () => {
    for (const q of [quote(), {...quote(),receivedPayments:[payment(0.01),payment(30.25)]}]) {
      const d = withSavedQuotation(structuredClone(defaultData),q);
      expect(parseBackup(JSON.stringify(d))).toEqual(d);
    }
  });
  it('preserves original data on invalid legacy payment records instead of silently rounding', () => {
    const d = withSavedQuotation(structuredClone(defaultData), {...quote(),receivedPayments:[payment(1.001)]});
    const original = JSON.stringify(d);
    let raw = original;
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>raw,setItem:(_key:string,value:string)=>{raw=value;}}});
    expect(() => readData()).toThrow();
    expect(() => saveData(structuredClone(defaultData),0)).toThrow();
    expect(raw).toBe(original);
  });
});

describe('exact storage snapshot protection', () => {
  let raw: string | null;
  beforeEach(() => {
    raw = null;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
      getItem: () => raw,
      setItem: (_key: string, value: string) => { raw = value; },
    }});
  });
  it('rejects different content with the same revision', () => {
    const original = JSON.stringify(structuredClone(defaultData));
    raw = original;
    const changed = JSON.stringify({...defaultData, business: {...defaultData.business, name:'Other tab'}});
    raw = changed;
    expect(() => saveData(structuredClone(defaultData), 0, false, original)).toThrow('otra pestaña');
    expect(raw).toBe(changed);
  });
  it('rejects a stale recovery after another tab repairs corrupted data', () => {
    const broken = 'broken original';
    raw = JSON.stringify(defaultData);
    const current = raw;
    expect(() => saveData(structuredClone(defaultData),0,true,broken)).toThrow('otra pestaña');
    expect(raw).toBe(current);
  });
  it('permits explicit recovery of unchanged corrupted data', () => {
    raw = 'broken original';
    const saved = saveData(structuredClone(defaultData),0,true,raw);
    expect(readData()).toEqual(saved);
    expect(saved.revision).toBe(1);
  });
  it('rejects writes after stored data has been deleted elsewhere', () => {
    const original = JSON.stringify(defaultData);
    raw = null;
    expect(() => saveData(structuredClone(defaultData),0,false,original)).toThrow('otra pestaña');
    expect(raw).toBeNull();
  });
  it('preserves the last successful snapshot when a write fails', () => {
    const original = JSON.stringify(defaultData);
    raw = original;
    localStorage.setItem = () => { throw new Error('quota'); };
    expect(() => saveData(withSavedQuotation(structuredClone(defaultData),quote()),0,false,original)).toThrow('almacenamiento está lleno');
    expect(raw).toBe(original);
  });
});
