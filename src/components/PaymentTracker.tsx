import { useState, type FormEvent } from 'react';
import { calculateReceived, fractionDigits, money } from '../lib/calculations';
import { displayDate, today } from '../lib/quotations';
import { quotationSchema, maxPaymentAmount, type Quotation } from '../types';
import { Field, Modal } from './ui';

export function PaymentTracker({ quote, onSave }: { quote: Quotation; onSave: (patch: Partial<Quotation>) => boolean }) {
  const payments = quote.receivedPayments ?? [];
  const totals = calculateReceived(quote.items, quote.currency, payments);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [removeId, setRemoveId] = useState<string | null>(null);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const value = Number(amount);
    const precision = fractionDigits(quote.currency);
    if (!Number.isFinite(value) || value <= 0 || value > maxPaymentAmount(quote.currency) || Number(value.toFixed(precision)) !== value || date > today()) {
      setError('Ingresá un importe positivo con la precisión de la moneda y una fecha no futura.');
      return;
    }
    const receivedPayments = [...payments, { id: crypto.randomUUID(), amount: value, date, note: note.trim() }];
    if (!quotationSchema.safeParse({ ...quote, receivedPayments }).success) {
      setError('No se pudo registrar el pago. Revisá la fecha, la precisión de la moneda, el límite acumulado de importes y el máximo de 500 pagos.');
      return;
    }
    if (onSave({ receivedPayments })) {
      setAmount('');
      setNote('');
    } else setError('No se pudo guardar el pago. Revisá el aviso de almacenamiento.');
  }
  return (
    <section className="panel form-section no-print" aria-label="Seguimiento de cobros">
      <h2>Seguimiento de cobros</h2>
      <p>Registro manual interno. No verifica transferencias ni emite comprobantes. No se incluye en el PDF.</p>
      <dl className="totals">
        <div><dt>Total cobrado</dt><dd data-testid="received-total">{money(totals.received, quote.currency)}</dd></div>
        <div><dt>Saldo pendiente</dt><dd data-testid="received-pending">{money(totals.pending, quote.currency)}</dd></div>
        {totals.excess > 0 && <div><dt>Excedente registrado</dt><dd data-testid="received-excess">{money(totals.excess, quote.currency)}</dd></div>}
      </dl>
      <form onSubmit={submit}>
        <div className="form-grid cols-2">
          <Field label="Importe recibido">
            <input type="number" required min={10 ** -fractionDigits(quote.currency)} max={maxPaymentAmount(quote.currency)} step={10 ** -fractionDigits(quote.currency)} value={amount} onChange={e => setAmount(e.target.value)} />
          </Field>
          <Field label="Fecha de cobro">
            <input type="date" required max={today()} value={date} onChange={e => setDate(e.target.value)} />
          </Field>
          <Field label="Nota del cobro (opcional)">
            <input maxLength={250} value={note} onChange={e => setNote(e.target.value)} />
          </Field>
        </div>
        {error && <p role="alert" className="alert alert-error">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={payments.length >= 500}>Registrar pago</button>
      </form>
      <h3>Historial de cobros</h3>
      {payments.length === 0 ? <p>Todavía no registraste cobros.</p> : (
        <ul>
          {payments.map(p => <li key={p.id}>
            {displayDate(p.date)} · {money(p.amount, quote.currency)} {p.note && <span>· {p.note}</span>}
            <button type="button" className="btn btn-small" onClick={() => setRemoveId(p.id)}>Eliminar registro</button>
          </li>)}
        </ul>
      )}
      {removeId && <Modal title="¿Eliminar registro de cobro?" onClose={() => setRemoveId(null)}>
        <p>Esto modifica únicamente tu registro interno, no devuelve dinero ni cancela una transferencia.</p>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={() => setRemoveId(null)}>Cancelar</button>
          <button type="button" className="btn btn-danger" onClick={() => {
            if (onSave({ receivedPayments: payments.filter(p => p.id !== removeId) })) setRemoveId(null);
          }}>Confirmar eliminación</button>
        </div>
      </Modal>}
    </section>
  );
}
