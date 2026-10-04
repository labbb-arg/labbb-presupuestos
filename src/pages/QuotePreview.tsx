import { Link, useNavigate, useParams } from 'react-router-dom';
import { Copy, Pencil, Printer } from 'lucide-react';
import { useStore } from '../store';
import { statuses, type Quotation } from '../types';
import { PageHeader, StatusBadge } from '../components/ui';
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
        <PageHeader title="Quotation not found" />
        <Link className="btn" to="/quotations">
          Back to quotations
        </Link>
      </>
    );
  function update(patch: Partial<Quotation>) {
    if (quote && saveQuote({ ...quote, ...patch, updatedAt: new Date().toISOString() }))
      notify('Quotation updated.');
  }
  function print() {
    const previous = document.title;
    document.title = `Quotation ${quote!.number}`;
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
          eyebrow="QUOTATION PREVIEW"
          title={quote.number}
          description={`Prepared for ${quote.customer.name}`}
        >
          <button
            className="btn"
            onClick={() => {
              const copiedId = duplicate(quote);
              if (copiedId) navigate(`/quotations/${copiedId}/edit`);
            }}
          >
            <Copy size={17} />
            Duplicate
          </button>
          <Link className="btn" to={`/quotations/${quote.id}/edit`}>
            <Pencil size={17} />
            Edit quotation
          </Link>
          <button className="btn btn-primary" onClick={print}>
            <Printer size={18} />
            Print Quotation
          </button>
        </PageHeader>
        <div className="preview-toolbar">
          <div className="preview-status">
            <StatusBadge status={effectiveStatus(quote)} />
            <label>
              Set status
              <select
                aria-label="Quotation status"
                value={quote.status}
                onChange={(e) => update({ status: e.target.value as Quotation['status'] })}
              >
                {statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="template-picker" role="group" aria-label="Quotation template">
            <span>Template</span>
            {(['classic', 'modern'] as const).map((template) => (
              <button
                className={quote.template === template ? 'selected' : ''}
                aria-pressed={quote.template === template}
                onClick={() => update({ template })}
                key={template}
              >
                {template === 'classic' ? 'Classic' : 'Modern'}
              </button>
            ))}
          </div>
        </div>
        <p className="print-help">
          To export a PDF, choose “Save as PDF” in the print dialog. Use A4 paper and turn off
          browser headers and footers.
        </p>
      </div>
      <div className="document-stage">
        <QuoteDocument quote={quote} />
      </div>
    </>
  );
}
