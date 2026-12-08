import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Save, Eye, FileText } from 'lucide-react';
import { useStore } from '../store';
import { quotationSchema, statuses, type Quotation } from '../types';
import { newQuotation } from '../lib/quotations';
import { Field, PageHeader, useUnsavedChanges } from '../components/ui';
import { ItemEditor } from '../components/ItemEditor';
import { Totals } from '../components/Totals';

export function QuoteEditor() {
  const { id } = useParams();
  const { data } = useStore();
  const existing = data.quotations.find((q) => q.id === id);
  if (id && !existing)
    return (
      <>
        <PageHeader title="Quotation not found" />
        <Link className="btn" to="/quotations">
          Back to quotations
        </Link>
      </>
    );
  return (
    <EditorForm key={id || 'new'} initial={existing || newQuotation(data)} isNew={!existing} />
  );
}
function EditorForm({ initial, isNew }: { initial: Quotation; isNew: boolean }) {
  const { data, saveQuote, notify } = useStore();
  const [quote, setQuote] = useState(initial);
  const baseline = useRef(JSON.stringify(initial));
  const [error, setError] = useState('');
  const [destination, setDestination] = useState('');
  const navigate = useNavigate();
  useUnsavedChanges(JSON.stringify(quote) !== baseline.current && !destination);
  useEffect(() => {
    if (destination) navigate(destination);
  }, [destination, navigate]);
  const update = (patch: Partial<Quotation>) => setQuote((q) => ({ ...q, ...patch }));
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = quotationSchema.safeParse({
      ...quote,
      currency: quote.currency.trim().toUpperCase(),
      updatedAt: new Date().toISOString(),
    });
    if (!parsed.success) {
      setError(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(' '));
      return;
    }
    if (
      data.quotations.some(
        (q) => q.id !== quote.id && q.number.toLowerCase() === parsed.data.number.toLowerCase(),
      )
    ) {
      setError('This quote number is already in use. Choose a unique number.');
      return;
    }
    if (saveQuote(parsed.data)) {
      baseline.current = JSON.stringify(parsed.data);
      notify('Quotation saved.');
      const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      setDestination(button?.value === 'list' ? '/quotations' : `/quotations/${quote.id}`);
    }
  }
  return (
    <form onSubmit={submit}>
      <PageHeader
        eyebrow="BUILD YOUR QUOTATION"
        title={isNew ? 'New quotation' : 'Edit quotation'}
        description="A few details. A professional first impression."
      >
        <Link to="/quotations" className="btn">
          Cancel
        </Link>
        <button className="btn btn-primary" type="submit" value="preview">
          <Eye size={18} />
          Save & preview
        </button>
      </PageHeader>
      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      <div className="editor-layout">
        <div className="editor-main">
          <section className="panel form-section">
            <div className="section-heading">
              <h2>
                <span className="section-index">01</span>Quotation details
              </h2>
              <FileText size={20} className="muted" />
            </div>
            <div className="form-grid cols-2">
              <Field label="Quote number *">
                <input
                  required
                  maxLength={60}
                  value={quote.number}
                  onChange={(e) => update({ number: e.target.value })}
                />
              </Field>
              <Field label="Status">
                <select
                  value={quote.status}
                  onChange={(e) => update({ status: e.target.value as Quotation['status'] })}
                >
                  {statuses.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </Field>
              <Field label="Quote date *">
                <input
                  type="date"
                  required
                  value={quote.date}
                  onChange={(e) => update({ date: e.target.value })}
                />
              </Field>
              <Field label="Valid until *">
                <input
                  type="date"
                  min={quote.date}
                  required
                  value={quote.validUntil}
                  onChange={(e) => update({ validUntil: e.target.value })}
                />
              </Field>
              <Field label="Currency *" hint="Choose a currency or enter your own code.">
                <input
                  list="currencies"
                  required
                  pattern="[A-Z0-9]{1,8}"
                  maxLength={8}
                  value={quote.currency}
                  onChange={(e) => update({ currency: e.target.value.toUpperCase() })}
                />
                <datalist id="currencies">
                  {['ARS', 'USD', 'EUR', 'GBP', 'CNY'].map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </Field>
            </div>
          </section>
          <section className="panel form-section">
            <div className="section-heading">
              <h2>
                <span className="section-index">02</span>Customer information
              </h2>
            </div>
            <div className="form-grid cols-2">
              <Field label="Customer name *">
                <input
                  required
                  maxLength={250}
                  placeholder="Example Customer"
                  value={quote.customer.name}
                  onChange={(e) =>
                    update({ customer: { ...quote.customer, name: e.target.value } })
                  }
                />
              </Field>
              <Field label="Customer email">
                <input
                  type="email"
                  maxLength={250}
                  placeholder="customer@example.com"
                  value={quote.customer.email}
                  onChange={(e) =>
                    update({ customer: { ...quote.customer, email: e.target.value } })
                  }
                />
              </Field>
              <Field label="Contact person">
                <input
                  maxLength={250}
                  placeholder="Contact name"
                  value={quote.customer.contact}
                  onChange={(e) =>
                    update({ customer: { ...quote.customer, contact: e.target.value } })
                  }
                />
              </Field>
              <Field label="Customer address">
                <textarea
                  rows={2}
                  maxLength={10000}
                  placeholder="Customer address"
                  value={quote.customer.address}
                  onChange={(e) =>
                    update({ customer: { ...quote.customer, address: e.target.value } })
                  }
                />
              </Field>
            </div>
          </section>
          <ItemEditor
            items={quote.items}
            currency={quote.currency}
            defaultTax={data.preferences.taxRate}
            onChange={(items) => update({ items })}
          />
          <section className="panel form-section">
            <div className="section-heading">
              <h2>
                <span className="section-index">04</span>Notes & terms
              </h2>
            </div>
            <div className="form-grid cols-2">
              {(
                [
                  { key: 'notes', label: 'Notes' },
                  { key: 'paymentTerms', label: 'Payment terms' },
                  { key: 'terms', label: 'Terms & conditions' },
                  { key: 'deliveryTerms', label: 'Delivery / service terms' },
                ] as const
              ).map((f) => (
                <Field label={f.label} key={f.key}>
                  <textarea
                    rows={4}
                    maxLength={10000}
                    value={quote[f.key]}
                    onChange={(e) => update({ [f.key]: e.target.value })}
                  />
                </Field>
              ))}
            </div>
          </section>
        </div>
        <aside className="editor-summary">
          <section className="panel summary-panel">
            <div className="section-heading">
              <h2>Quotation summary</h2>
              <span className="currency-tag">{quote.currency || 'ARS'}</span>
            </div>
            <Totals items={quote.items} currency={quote.currency || 'ARS'} />
            <div className="summary-footnote">
              Totals update as you edit. Each line is rounded to the currency’s precision.
            </div>
            <button className="btn btn-primary full-width" type="submit" value="preview">
              <Eye size={18} />
              Save & preview
            </button>
            <button className="btn full-width" type="submit" value="list">
              <Save size={17} />
              Save quotation
            </button>
          </section>
          <p className="side-note">
            * Required fields
            <br />
            Your quotation is saved only when you choose Save.
          </p>
        </aside>
      </div>
    </form>
  );
}
