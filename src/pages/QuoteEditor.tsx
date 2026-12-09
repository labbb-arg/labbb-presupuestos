import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Save, Eye, FileText } from 'lucide-react';
import { useStore } from '../store';
import { quotationSchema, statuses, type Quotation } from '../types';
import { newQuotation } from '../lib/quotations';
import { Field, PageHeader, useUnsavedChanges, statusLabels } from '../components/ui';
import { ItemEditor } from '../components/ItemEditor';
import { Totals } from '../components/Totals';

export function QuoteEditor() {
  const { id } = useParams();
  const { data } = useStore();
  const existing = data.quotations.find((q) => q.id === id);
  if (id && !existing)
    return (
      <>
        <PageHeader title="Presupuesto no encontrado" />
        <Link className="btn" to="/quotations">
          Volver a presupuestos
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
      setError('Revisá los datos del presupuesto: campos obligatorios, fechas, importes y porcentajes. La fecha de vencimiento no puede ser anterior a la emisión.');
      return;
    }
    if (
      data.quotations.some(
        (q) => q.id !== quote.id && q.number.toLowerCase() === parsed.data.number.toLowerCase(),
      )
    ) {
      setError('Este número de presupuesto ya está en uso. Elegí otro.');
      return;
    }
    if (saveQuote(parsed.data)) {
      baseline.current = JSON.stringify(parsed.data);
      notify('Presupuesto guardado.');
      const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      setDestination(button?.value === 'list' ? '/quotations' : `/quotations/${quote.id}`);
    }
  }
  return (
    <form onSubmit={submit}>
      <PageHeader
        eyebrow="ARMÁ TU PRESUPUESTO"
        title={isNew ? 'Nuevo presupuesto' : 'Editar presupuesto'}
        description="Cargá los detalles para presentar tu propuesta profesional."
      >
        <Link to="/quotations" className="btn">
          Cancelar
        </Link>
        <button className="btn btn-primary" type="submit" value="preview">
          <Eye size={18} />
          Guardar y previsualizar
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
                <span className="section-index">01</span>Datos del presupuesto
              </h2>
              <FileText size={20} className="muted" />
            </div>
            <div className="form-grid cols-2">
              <Field label="Número de presupuesto *">
                <input
                  required
                  maxLength={60}
                  value={quote.number}
                  onChange={(e) => update({ number: e.target.value })}
                />
              </Field>
              <Field label="Estado">
                <select
                  value={quote.status}
                  onChange={(e) => update({ status: e.target.value as Quotation['status'] })}
                >
                  {statuses.map((s) => (
                    <option key={s} value={s}>{statusLabels[s]}</option>
                  ))}
                </select>
              </Field>
              <Field label="Fecha de emisión *">
                <input
                  type="date"
                  required
                  value={quote.date}
                  onChange={(e) => update({ date: e.target.value })}
                />
              </Field>
              <Field label="Válido hasta *">
                <input
                  type="date"
                  min={quote.date}
                  required
                  value={quote.validUntil}
                  onChange={(e) => update({ validUntil: e.target.value })}
                />
              </Field>
              <Field label="Moneda *" hint="Elegí una moneda o ingresá tu propio código. No se puede cambiar mientras haya pagos registrados.">
                <input
                  disabled={!!quote.receivedPayments?.length}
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
                <span className="section-index">02</span>Datos del cliente
              </h2>
            </div>
            <div className="form-grid cols-2">
              <Field label="Nombre del cliente *">
                <input
                  required
                  maxLength={250}
                  placeholder="Cliente de ejemplo"
                  value={quote.customer.name}
                  onChange={(e) =>
                    update({ customer: { ...quote.customer, name: e.target.value } })
                  }
                />
              </Field>
              <Field label="Correo del cliente">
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
              <Field label="Persona de contacto">
                <input
                  maxLength={250}
                  placeholder="Nombre de contacto"
                  value={quote.customer.contact}
                  onChange={(e) =>
                    update({ customer: { ...quote.customer, contact: e.target.value } })
                  }
                />
              </Field>
              <Field label="Dirección del cliente">
                <textarea
                  rows={2}
                  maxLength={10000}
                  placeholder="Dirección del cliente"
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
                <span className="section-index">04</span>Notas y condiciones
              </h2>
            </div>
            <div className="form-grid cols-2">
              {(
                [
                  { key: 'notes', label: 'Notas' },
                  { key: 'paymentTerms', label: 'Condiciones de pago' },
                  { key: 'terms', label: 'Términos y condiciones' },
                  { key: 'deliveryTerms', label: 'Condiciones de entrega o servicio' },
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
              <h2>Resumen del presupuesto</h2>
              <span className="currency-tag">{quote.currency || 'ARS'}</span>
            </div>
            <Field label="Seña solicitada (%)" hint="Opcional. No registra un pago recibido.">
              <input type="number" min="0" max="100" step="0.01"
                value={quote.advancePercent ?? ''}
                placeholder="0"
                onChange={(e) => update({ advancePercent: e.target.value === '' ? undefined : Number(e.target.value) })}
              />
            </Field>
            <Totals items={quote.items} currency={quote.currency || 'ARS'} advancePercent={quote.advancePercent} />
            <div className="summary-footnote">
              Los totales se actualizan mientras editás. Cada importe se redondea según la precisión de la moneda.
            </div>
            <button className="btn btn-primary full-width" type="submit" value="preview">
              <Eye size={18} />
              Guardar y previsualizar
            </button>
            <button className="btn full-width" type="submit" value="list">
              <Save size={17} />
              Guardar presupuesto
            </button>
          </section>
          <p className="side-note">
            * Campos obligatorios
            <br />
            El presupuesto se guarda únicamente cuando elegís Guardar.
          </p>
        </aside>
      </div>
    </form>
  );
}
