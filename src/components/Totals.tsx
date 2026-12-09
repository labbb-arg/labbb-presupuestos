import { calculate, calculateAdvance, money } from '../lib/calculations';
import type { Item } from '../types';

export function Totals({ items, currency, advancePercent = 0 }: { items: Item[]; currency: string; advancePercent?: number }) {
  const totals = calculate(items, currency);
  const payment = Number.isFinite(advancePercent) && advancePercent > 0 && advancePercent <= 100 ? calculateAdvance(items, currency, advancePercent) : null;
  return (
    <dl className="totals" aria-live="polite">
      <div>
        <dt>Subtotal</dt>
        <dd>{money(totals.subtotal, currency)}</dd>
      </div>
      <div>
        <dt>Descuento</dt>
        <dd>− {money(totals.discount, currency)}</dd>
      </div>
      <div>
        <dt>Impuesto</dt>
        <dd>{money(totals.tax, currency)}</dd>
      </div>
      <div className="grand-total">
        <dt>Total final</dt>
        <dd data-testid="grand-total">{money(totals.total, currency)}</dd>
      </div>
      {payment && (
        <>
          <div>
            <dt>Seña solicitada ({advancePercent.toLocaleString('es-AR')} %)</dt>
            <dd data-testid="advance-amount">{money(payment.advance, currency)}</dd>
          </div>
          <div>
            <dt>Saldo después de la seña</dt>
            <dd data-testid="advance-balance">{money(payment.balance, currency)}</dd>
          </div>
        </>
      )}
    </dl>
  );
}
