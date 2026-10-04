import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useStore } from '../store';
import { EmptyState, PageHeader } from '../components/ui';
import { QuoteTable } from '../components/QuoteTable';
import { statuses } from '../types';
import { effectiveStatus } from '../lib/quotations';
import { calculate } from '../lib/calculations';

export function Quotations() {
  const { data } = useStore();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All statuses');
  const [sort, setSort] = useState('updated');
  const filtered = useMemo(
    () =>
      data.quotations
        .filter(
          (q) =>
            `${q.number} ${q.customer.name} ${q.customer.contact}`
              .toLowerCase()
              .includes(search.toLowerCase()) &&
            (status === 'All statuses' || effectiveStatus(q) === status),
        )
        .sort((a, b) => {
          if (sort === 'customer') return a.customer.name.localeCompare(b.customer.name);
          if (sort === 'number')
            return a.number.localeCompare(b.number, undefined, { numeric: true });
          if (sort === 'amount')
            return (
              a.currency.localeCompare(b.currency) ||
              calculate(b.items, b.currency).total - calculate(a.items, a.currency).total
            );
          if (sort === 'date') return b.date.localeCompare(a.date);
          return b.updatedAt.localeCompare(a.updatedAt);
        }),
    [data.quotations, search, status, sort],
  );
  return (
    <>
      <PageHeader
        eyebrow="KEEP BUSINESS MOVING"
        title="Quotations"
        description="Find, refine, and follow up on your quotations."
      >
        <Link className="btn btn-primary" to="/quotations/new">
          <Plus size={18} />
          Create New Quotation
        </Link>
      </PageHeader>
      <section className="panel">
        <div className="list-toolbar">
          <label className="search-field">
            <Search size={18} />
            <input
              aria-label="Search quotations"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search number or customer…"
            />
          </label>
          <div className="list-filters">
            <SlidersHorizontal size={17} />
            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option>All statuses</option>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select
              aria-label="Sort quotations"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="updated">Recently updated</option>
              <option value="date">Date: newest first</option>
              <option value="number">Quote number</option>
              <option value="customer">Customer: A–Z</option>
              <option value="amount">Amount: high to low (by currency)</option>
            </select>
          </div>
        </div>
        {filtered.length ? (
          <QuoteTable quotations={filtered} />
        ) : (
          <EmptyState filtered={data.quotations.length > 0} />
        )}
        <div className="table-footer">
          {filtered.length} of {data.quotations.length} quotations
        </div>
      </section>
    </>
  );
}
