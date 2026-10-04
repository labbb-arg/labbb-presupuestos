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
    { label: 'Total quotations', value: quotes.length, icon: FileText, color: 'blue' },
    {
      label: 'Draft',
      value: quotes.filter((q) => effectiveStatus(q) === 'Draft').length,
      icon: Pencil,
      color: 'gray',
    },
    {
      label: 'Sent',
      value: quotes.filter((q) => effectiveStatus(q) === 'Sent').length,
      icon: Send,
      color: 'amber',
    },
    {
      label: 'Accepted',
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
        eyebrow="YOUR WORKSPACE, AT A GLANCE"
        title="Dashboard"
        description="A clear view of every quotation, from draft to decision."
      >
        <Link className="btn btn-primary" to="/quotations/new">
          <Plus size={18} />
          Create New Quotation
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
            <strong>{value.toLocaleString()}</strong>
            <small>
              {label === 'Total quotations' ? 'All your quotations' : `${label} quotations`}
            </small>
          </div>
        ))}
      </div>
      <div className="overview-grid">
        <section className="value-card">
          <div className="eyebrow">
            <Banknote size={18} />
            TOTAL QUOTED VALUE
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
          <p>All quotations, grouped by currency.</p>
          <span className="value-card-detail">No currency conversion applied</span>
        </section>
        <section className="setup-card">
          <div className="setup-icon">
            <SlidersHorizontal size={22} />
          </div>
          <div>
            <h2>Make every quote yours</h2>
            <p>Add your business details, choose a template, and set your default terms.</p>
            <Link className="text-link" to="/settings">
              Business settings
            </Link>
          </div>
        </section>
      </div>
      <section className="panel recent-panel">
        <div className="section-heading">
          <div>
            <h2>Recent quotations</h2>
            <p>Your latest work, all in one place.</p>
          </div>
          <Link to="/quotations" className="text-link">
            View all quotations
          </Link>
        </div>
        {quotes.length ? <QuoteTable quotations={quotes.slice(0, 5)} compact /> : <EmptyState />}
      </section>
      <div className="workflow-note">
        <span>
          01 <strong>Create</strong>
        </span>
        <span>
          02 <strong>Review</strong>
        </span>
        <span>
          03 <strong>Print & share</strong>
        </span>
        <p>From a blank page to a professional quotation.</p>
      </div>
    </>
  );
}
