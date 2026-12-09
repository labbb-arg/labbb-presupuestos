import { calculate, money } from '../lib/calculations';
import type { Item } from '../types';

export function Totals({ items, currency }: { items: Item[]; currency: string }) {
  const totals = calculate(items, currency);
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
    </dl>
  );
}
