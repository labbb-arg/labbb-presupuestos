import Decimal from 'decimal.js';
import type { Item } from '../types';

export function fractionDigits(currency: string) {
  if (!/^[A-Z]{3}$/.test(currency)) return 2;
  try {
    return (
      new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
        .maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
}

export function calculate(items: Item[], currency = 'ARS') {
  const precision = fractionDigits(currency);
  const round = (n: Decimal) => n.toDecimalPlaces(precision, Decimal.ROUND_HALF_UP);
  const lines = items.map((item) => {
    const subtotal = round(new Decimal(item.quantity || 0).times(item.unitPrice || 0));
    const discount = round(subtotal.times(item.discount || 0).div(100));
    const tax = round(
      subtotal
        .minus(discount)
        .times(item.tax || 0)
        .div(100),
    );
    return {
      subtotal: subtotal.toNumber(),
      discount: discount.toNumber(),
      tax: tax.toNumber(),
      total: subtotal.minus(discount).plus(tax).toNumber(),
    };
  });
  const sum = (key: keyof (typeof lines)[number]) =>
    lines.reduce((acc, row) => acc.plus(row[key]), new Decimal(0)).toNumber();
  return {
    lines,
    subtotal: sum('subtotal'),
    discount: sum('discount'),
    tax: sum('tax'),
    total: sum('total'),
  };
}

export function money(amount: number, currency: string, unitPrice = false) {
  try {
    return new Intl.NumberFormat(currency === 'ARS' ? 'es-AR' : 'en-US', {
      style: 'currency',
      currency,
      currencyDisplay: 'code',
      ...(unitPrice ? { maximumFractionDigits: Math.max(4, fractionDigits(currency)) } : {}),
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: unitPrice ? 4 : 2 })}`;
  }
}

/** A requested advance is a quote term, not proof of payment. */
export function calculateAdvance(items: Item[], currency: string, percent = 0) {
  const total = new Decimal(calculate(items, currency).total);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100)
    throw new Error('La seña debe estar entre 0 y 100 %.'); 
  const advance = total.times(percent).div(100).toDecimalPlaces(fractionDigits(currency), Decimal.ROUND_HALF_UP);
  return { advance: advance.toNumber(), balance: total.minus(advance).toNumber() };
}

export function calculateReceived(items: Item[], currency: string, payments: { amount: number }[] = []) {
  const total = new Decimal(calculate(items, currency).total);
  const received = payments.reduce((sum, p) => sum.plus(p.amount), new Decimal(0)).toDecimalPlaces(fractionDigits(currency), Decimal.ROUND_HALF_UP);
  const difference = total.minus(received);
  return { received: received.toNumber(), pending: Decimal.max(0, difference).toNumber(), excess: Decimal.max(0, difference.negated()).toNumber() };
}
