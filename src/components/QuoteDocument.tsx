import type { Quotation } from '../types';
import { displayDate } from '../lib/quotations';
import { calculate, money } from '../lib/calculations';
import { Totals } from './Totals';

export function QuoteDocument({ quote }: { quote: Quotation }) {
  const business = quote.business;
  const totals = calculate(quote.items, quote.currency);
  return (
    <article
      className={`quote-document template-${quote.template}`}
      aria-label="Quotation document"
    >
      <header className="document-header">
        <div className="document-business">
          {business.logo && (
            <img className="business-logo" src={business.logo} alt="Business logo" />
          )}
          <h2>{business.name || 'Your Business Name'}</h2>
          <div className="address-text">{business.address}</div>
          <p>
            {business.email || 'hello@example.com'}
            {business.phone && (
              <>
                <br />
                {business.phone}
              </>
            )}
            {business.website && (
              <>
                <br />
                {business.website}
              </>
            )}
          </p>
        </div>
        <div className="document-title">
          <span>QUOTATION</span>
          <strong>{quote.number}</strong>
          <p>
            Prepared with care.
            <br />
            Ready for your consideration.
          </p>
        </div>
      </header>
      <section className="document-meta">
        <div>
          <h3>PREPARED FOR</h3>
          <strong>{quote.customer.name}</strong>
          {quote.customer.contact && <p>{quote.customer.contact}</p>}
          <p>{quote.customer.email}</p>
          <div className="address-text">{quote.customer.address}</div>
        </div>
        <dl>
          <div>
            <dt>Quote date</dt>
            <dd>{displayDate(quote.date)}</dd>
          </div>
          <div>
            <dt>Valid until</dt>
            <dd>{displayDate(quote.validUntil)}</dd>
          </div>
          <div>
            <dt>Currency</dt>
            <dd>{quote.currency}</dd>
          </div>
        </dl>
      </section>
      <table className="document-table">
        <colgroup>
          <col style={{ width: '35%' }} />
          <col style={{ width: '12%' }} />
          <col style={{ width: '15%' }} />
          <col style={{ width: '10%' }} />
          <col style={{ width: '10%' }} />
          <col style={{ width: '18%' }} />
        </colgroup>
        <thead>
          <tr>
            <th>Item / Description</th>
            <th>Qty / Unit</th>
            <th className="numeric">Unit price</th>
            <th className="numeric">Disc.</th>
            <th className="numeric">Tax</th>
            <th className="numeric">Total</th>
          </tr>
        </thead>
        <tbody>
          {quote.items.map((item, index) => (
            <tr key={item.id}>
              <td>
                <strong>{item.name}</strong>
                <div className="item-description">{item.description}</div>
              </td>
              <td>
                {item.quantity}
                <small>{item.unit}</small>
              </td>
              <td className="numeric">{money(item.unitPrice, quote.currency, true)}</td>
              <td className="numeric">{item.discount}%</td>
              <td className="numeric">{item.tax}%</td>
              <td className="numeric">
                <strong>{money(totals.lines[index].total, quote.currency)}</strong>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="document-total">
        <Totals items={quote.items} currency={quote.currency} />
      </div>
      <section className="document-terms">
        {(
          [
            { key: 'notes', label: 'Notes' },
            { key: 'paymentTerms', label: 'Payment terms' },
            { key: 'deliveryTerms', label: 'Delivery / service terms' },
            { key: 'terms', label: 'Terms & conditions' },
          ] as const
        ).map(
          (f) =>
            quote[f.key] && (
              <div key={f.key}>
                <h3>{f.label}</h3>
                <p>{quote[f.key]}</p>
              </div>
            ),
        )}
      </section>
      <div className="signature-grid">
        <div>
          <span />
          Authorized signature
        </div>
        <div>
          <span />
          Customer acceptance / Date
        </div>
      </div>
      <footer className="document-footer">
        <span>{business.name || 'Your Business Name'}</span>
        <span>{quote.number}</span>
      </footer>
    </article>
  );
}
