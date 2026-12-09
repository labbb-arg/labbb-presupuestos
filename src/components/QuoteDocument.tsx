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
      aria-label="Documento del presupuesto"
    >
      <header className="document-header">
        <div className="document-business">
          {business.logo && (
            <img className="business-logo" src={business.logo} alt="Logo del negocio" />
          )}
          <h2>{business.name || 'Nombre de tu negocio'}</h2>
          <div className="address-text">{business.address}</div>
          <p>
            {business.email}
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
          <span>PRESUPUESTO</span>
          <strong>{quote.number}</strong>
        </div>
      </header>
      <section className="document-meta">
        <div>
          <h3>PREPARADO PARA</h3>
          <strong>{quote.customer.name}</strong>
          {quote.customer.contact && <p>{quote.customer.contact}</p>}
          <p>{quote.customer.email}</p>
          <div className="address-text">{quote.customer.address}</div>
        </div>
        <dl>
          <div>
            <dt>Fecha de emisión</dt>
            <dd>{displayDate(quote.date)}</dd>
          </div>
          <div>
            <dt>Válido hasta</dt>
            <dd>{displayDate(quote.validUntil)}</dd>
          </div>
          <div>
            <dt>Moneda</dt>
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
            <th>Ítem / Descripción</th>
            <th>Cant. / Unidad</th>
            <th className="numeric">Precio unitario</th>
            <th className="numeric">Desc.</th>
            <th className="numeric">Impuesto</th>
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
                {item.quantity.toLocaleString('es-AR', { maximumFractionDigits: 3 })}
                <small>{item.unit}</small>
              </td>
              <td className="numeric">{money(item.unitPrice, quote.currency, true)}</td>
              <td className="numeric">{item.discount.toLocaleString('es-AR', { maximumFractionDigits: 2 })}%</td>
              <td className="numeric">{item.tax.toLocaleString('es-AR', { maximumFractionDigits: 2 })}%</td>
              <td className="numeric">
                <strong>{money(totals.lines[index].total, quote.currency)}</strong>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="document-total">
        <Totals items={quote.items} currency={quote.currency} advancePercent={quote.advancePercent} />
      </div>
      <section className="document-terms">
        {(
          [
            { key: 'notes', label: 'Notas' },
            { key: 'paymentTerms', label: 'Condiciones de pago' },
            { key: 'deliveryTerms', label: 'Condiciones de entrega o servicio' },
            { key: 'terms', label: 'Términos y condiciones' },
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
          Firma autorizada
        </div>
        <div>
          <span />
          Aceptación del cliente / Fecha
        </div>
      </div>
      <footer className="document-footer">
        <span>{business.name || 'Nombre de tu negocio'}</span>
        <span>{quote.number} · No válido como factura</span>
      </footer>
    </article>
  );
}
