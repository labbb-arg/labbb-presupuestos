import { Link } from 'react-router-dom';
import { Plus, FileText, Send, Check, Pencil, Banknote, SlidersHorizontal } from 'lucide-react';
import { useStore } from '../store';
import { PageHeader, EmptyState } from '../components/ui';
import { QuoteTable } from '../components/QuoteTable';
import { calculate, money } from '../lib/calculations';
import { effectiveStatus } from '../lib/quotations';
import Decimal from 'decimal.js';

export function Dashboard() {
  const { data } = useStore();
  const quotes = [...data.quotations].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const metrics = [
    { label: 'Total de presupuestos', value: quotes.length, icon: FileText, color: 'blue' },
    {
      label: 'Borradores',
      value: quotes.filter((q) => effectiveStatus(q) === 'Draft').length,
      icon: Pencil,
      color: 'gray',
    },
    {
      label: 'Enviados',
      value: quotes.filter((q) => effectiveStatus(q) === 'Sent').length,
      icon: Send,
      color: 'amber',
    },
    {
      label: 'Aceptados',
      value: quotes.filter((q) => effectiveStatus(q) === 'Accepted').length,
      icon: Check,
      color: 'green',
    },
  ];
  const amounts = quotes.reduce<Record<string, Decimal>>((acc, q) => {
    acc[q.currency] = (acc[q.currency] || new Decimal(0)).plus(
      calculate(q.items, q.currency).total,
    );
    return acc;
  }, {});
  return (
    <>
      <PageHeader
        eyebrow="TU NEGOCIO DE UN VISTAZO"
        title="Inicio"
        description="Consultá tus presupuestos y su evolución en un solo lugar."
      >
        <Link className="btn btn-primary" to="/quotations/new">
          <Plus size={18} />
          Crear presupuesto
        </Link>
      </PageHeader>
      <div className="stats-grid">
        {metrics.map(({ label, value, icon: Icon, color }) => (
          <div className="stat-card" key={label}>
            <div className="stat-label">
              {label}
              <span className={`stat-icon ${color}`}>
                <Icon size={18} />
              </span>
            </div>
            <strong>{value.toLocaleString('es-AR')}</strong>
            <small>
              {label === 'Total de presupuestos' ? 'Todos tus presupuestos' : `Presupuestos ${label.toLowerCase()}`}
            </small>
          </div>
        ))}
      </div>
      <div className="overview-grid">
        <section className="value-card">
          <div className="eyebrow">
            <Banknote size={18} />
            IMPORTE TOTAL PRESUPUESTADO
          </div>
          <div className="currency-totals">
            {Object.entries(amounts).length ? (
              Object.entries(amounts).map(([currency, value]) => (
                <strong key={currency}>{money(value.toNumber(), currency)}</strong>
              ))
            ) : (
              <strong>{money(0, data.preferences.currency)}</strong>
            )}
          </div>
          <p>Todos los presupuestos, agrupados por moneda.</p>
          <span className="value-card-detail">Sin conversión de moneda</span>
        </section>
        <section className="setup-card">
          <div className="setup-icon">
            <SlidersHorizontal size={22} />
          </div>
          <div>
            <h2>Personalizá tus presupuestos</h2>
            <p>Cargá los datos de tu negocio, elegí una plantilla y definí tus condiciones habituales.</p>
            <Link className="text-link" to="/settings">
              Configurar negocio
            </Link>
          </div>
        </section>
      </div>
      <section className="panel recent-panel">
        <div className="section-heading">
          <div>
            <h2>Presupuestos recientes</h2>
            <p>Tus últimos presupuestos, en un solo lugar.</p>
          </div>
          <Link to="/quotations" className="text-link">
            Ver todos los presupuestos
          </Link>
        </div>
        {quotes.length ? <QuoteTable quotations={quotes.slice(0, 5)} compact /> : <EmptyState />}
      </section>
      <div className="workflow-note">
        <span>
          01 <strong>Crear</strong>
        </span>
        <span>
          02 <strong>Revisar</strong>
        </span>
        <span>
          03 <strong>Imprimir y compartir</strong>
        </span>
        <p>De una página en blanco a un presupuesto profesional.</p>
      </div>
    </>
  );
}
