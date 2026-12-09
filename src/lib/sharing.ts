import type { Quotation } from '../types';
import { calculate, calculateAdvance, money } from './calculations';
import { displayDate } from './quotations';

/** Share only customer-facing summary; never include internal payment records. */
export function quotationMessage(q: Quotation) {
  const total = calculate(q.items, q.currency).total;
  const lines = [
    q.business.name.trim() ? q.business.name.trim() : '',
    `Presupuesto ${q.number}`,
    `Total: ${money(total, q.currency)}`,
    `Válido hasta: ${displayDate(q.validUntil)}`,
  ].filter(Boolean);
  if (q.advancePercent && q.advancePercent > 0) {
    const a = calculateAdvance(q.items, q.currency, q.advancePercent);
    lines.push(`Seña solicitada: ${money(a.advance, q.currency)}`, `Saldo después de la seña: ${money(a.balance, q.currency)}`);
  }
  lines.push('Te comparto el detalle en el PDF. Cualquier consulta, estoy a disposición.');
  return lines.join('\n');
}
export function whatsappUrl(message: string) {
  return 'https://wa.me/?text=' + encodeURIComponent(message);
}
