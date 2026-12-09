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
              <th>N.º de presupuesto</th>
              <th>Cliente</th>
              <th>Fecha</th>
              {!compact && <th>Válido hasta</th>}
              <th className="numeric">Importe</th>
              <th>Estado</th>
              <th className="actions-heading">Acciones</th>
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
                      aria-label={`Ver ${q.number}`}
                      title="Ver"
                    >
                      <Eye size={17} />
                    </Link>
                    {!compact && (
                      <>
                        <Link
                          className="icon-button"
                          to={`/quotations/${q.id}/edit`}
                          aria-label={`Editar ${q.number}`}
                          title="Editar"
                        >
                          <Pencil size={17} />
                        </Link>
                        <button
                          className="icon-button"
                          aria-label={`Duplicar ${q.number}`}
                          title="Duplicar"
                          onClick={() => {
                            const id = duplicate(q);
                            if (id) navigate(`/quotations/${id}/edit`);
                          }}
                        >
                          <Copy size={17} />
                        </button>
                        <button
                          className="icon-button danger"
                          aria-label={`Eliminar ${q.number}`}
                          title="Eliminar"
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
        <Modal title="¿Eliminar presupuesto?" onClose={() => setDeleting(null)}>
          <p>
            <strong>{deleting.number}</strong> se eliminará de este navegador. Exportá un respaldo antes si necesitás conservar una copia.
          </p>
          <div className="modal-actions">
            <button className="btn" onClick={() => setDeleting(null)}>
              Cancelar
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
                  notify('Presupuesto eliminado.');
                  setDeleting(null);
                }
              }}
            >
              Eliminar presupuesto
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
