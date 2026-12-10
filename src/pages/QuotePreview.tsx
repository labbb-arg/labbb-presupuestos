import { Link, useNavigate, useParams } from 'react-router-dom';
import { Copy, Pencil, Printer } from 'lucide-react';
import { useStore } from '../store';
import { statuses, type Quotation } from '../types';
import { PageHeader, StatusBadge, statusLabels } from '../components/ui';
import { QuoteShare } from '../components/QuoteShare';
import { PdfActions } from '../components/PdfActions';
import { PaymentTracker } from '../components/PaymentTracker';
import { QuoteDocument } from '../components/QuoteDocument';
import { effectiveStatus } from '../lib/quotations';

export function QuotePreview() {
  const { id } = useParams();
  const { data, saveQuote, duplicate, notify } = useStore();
  const quote = data.quotations.find((q) => q.id === id);
  const navigate = useNavigate();
  if (!quote)
    return (
      <>
        <PageHeader title="Presupuesto no encontrado" />
        <Link className="btn" to="/quotations">
          Volver a presupuestos
        </Link>
      </>
    );
  function update(patch: Partial<Quotation>) {
    if (quote && saveQuote({ ...quote, ...patch, updatedAt: new Date().toISOString() })) {
      notify('Presupuesto actualizado.');
      return true;
    }
    return false;
  }
  function print() {
    const previous = document.title;
    document.title = `Presupuesto ${quote!.number}`;
    const restore = () => {
      document.title = previous;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    window.print();
  }
  return (
    <>
      <div className="no-print">
        <PageHeader
          eyebrow="VISTA PREVIA DEL PRESUPUESTO"
          title={quote.number}
          description={`Preparado para ${quote.customer.name}`}
        >
          <button
            className="btn"
            onClick={() => {
              const copiedId = duplicate(quote);
              if (copiedId) navigate(`/quotations/${copiedId}/edit`);
            }}
          >
            <Copy size={17} />
            Duplicar
          </button>
          <Link className="btn" to={`/quotations/${quote.id}/edit`}>
            <Pencil size={17} />
            Editar presupuesto
          </Link>
          <QuoteShare key={quote.id} quote={quote} />
          <button className="btn btn-primary" onClick={print}>
            <Printer size={18} />
            Imprimir o guardar PDF
          </button>
        </PageHeader>
        <PdfActions key={JSON.stringify(quote)} quote={quote} />
        <div className="preview-toolbar">
          <div className="preview-status">
            <StatusBadge status={effectiveStatus(quote)} />
            <label>
              Cambiar estado
              <select
                aria-label="Estado del presupuesto"
                value={quote.status}
                onChange={(e) => update({ status: e.target.value as Quotation['status'] })}
              >
                {statuses.map((s) => (
                  <option key={s} value={s}>{statusLabels[s]}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="template-picker" role="group" aria-label="Plantilla del presupuesto">
            <span>Plantilla</span>
            {(['classic', 'modern'] as const).map((template) => (
              <button
                className={quote.template === template ? 'selected' : ''}
                aria-pressed={quote.template === template}
                onClick={() => update({ template })}
                key={template}
              >
                {template === 'classic' ? 'Clásica' : 'Moderna'}
              </button>
            ))}
          </div>
        </div>
        <p className="print-help">
          Para exportar un PDF, elegí «Guardar como PDF» en la ventana de impresión. Usá papel A4 y desactivá los encabezados y pies de página del navegador.
        </p>
      </div>
      <PaymentTracker key={quote.id} quote={quote} onSave={update} />
      <div className="document-stage">
        <QuoteDocument quote={quote} />
      </div>
    </>
  );
}
