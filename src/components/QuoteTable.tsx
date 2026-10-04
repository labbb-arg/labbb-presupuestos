import { Link, useNavigate } from 'react-router-dom';
import { Copy, Pencil, Trash2, Eye } from 'lucide-react';
import { useState } from 'react';
import type { Quotation } from '../types';
import { money, calculate } from '../lib/calculations';
import { displayDate, effectiveStatus } from '../lib/quotations';
import { useStore } from '../store';
import { Modal, StatusBadge } from './ui';

export function QuoteTable({
  quotations,
  compact = false,
}: {
  quotations: Quotation[];
  compact?: boolean;
}) {
  const { data, commit, duplicate, notify } = useStore();
  const [deleting, setDeleting] = useState<Quotation | null>(null);
  const navigate = useNavigate();
  return (
    <>
      <div className="table-scroll">
        <table className="quote-table">
          <thead>
            <tr>
              <th>Quote No.</th>
              <th>Customer</th>
              <th>Date</th>
              {!compact && <th>Valid Until</th>}
              <th className="numeric">Amount</th>
              <th>Status</th>
              <th className="actions-heading">Actions</th>
            </tr>
          </thead>
          <tbody>
            {quotations.map((q) => (
              <tr key={q.id}>
                <td>
                  <Link className="quote-number" to={`/quotations/${q.id}`}>
                    {q.number}
                  </Link>
                </td>
                <td>
                  <span className="customer-name">{q.customer.name}</span>
                  {!compact && <small className="cell-detail">{q.customer.contact}</small>}
                </td>
                <td className="date-cell">{displayDate(q.date)}</td>
                {!compact && <td className="date-cell">{displayDate(q.validUntil)}</td>}
                <td className="numeric amount">
                  {money(calculate(q.items, q.currency).total, q.currency)}
                </td>
                <td>
                  <StatusBadge status={effectiveStatus(q)} />
                </td>
                <td>
                  <div className="row-actions">
                    <Link
                      className="icon-button"
                      to={`/quotations/${q.id}`}
                      aria-label={`View ${q.number}`}
                      title="View"
                    >
                      <Eye size={17} />
                    </Link>
                    {!compact && (
                      <>
                        <Link
                          className="icon-button"
                          to={`/quotations/${q.id}/edit`}
                          aria-label={`Edit ${q.number}`}
                          title="Edit"
                        >
                          <Pencil size={17} />
                        </Link>
                        <button
                          className="icon-button"
                          aria-label={`Duplicate ${q.number}`}
                          title="Duplicate"
                          onClick={() => {
                            const id = duplicate(q);
                            if (id) navigate(`/quotations/${id}/edit`);
                          }}
                        >
                          <Copy size={17} />
                        </button>
                        <button
                          className="icon-button danger"
                          aria-label={`Delete ${q.number}`}
                          title="Delete"
                          onClick={() => setDeleting(q)}
                        >
                          <Trash2 size={17} />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {deleting && (
        <Modal title="Delete quotation?" onClose={() => setDeleting(null)}>
          <p>
            <strong>{deleting.number}</strong> will be removed from this browser. Export a backup
            first if you need to keep a copy.
          </p>
          <div className="modal-actions">
            <button className="btn" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button
              className="btn btn-danger"
              onClick={() => {
                if (
                  commit({
                    ...data,
                    quotations: data.quotations.filter((q) => q.id !== deleting.id),
                  })
                ) {
                  notify('Quotation deleted.');
                  setDeleting(null);
                }
              }}
            >
              Delete quotation
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
