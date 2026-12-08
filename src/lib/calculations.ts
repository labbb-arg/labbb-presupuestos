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
