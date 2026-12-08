import { Plus, Trash2, ChevronUp, ChevronDown } from 'lucide-react';
import { MAX_UNIT_PRICE, type Item } from '../types';
import { newItem } from '../lib/quotations';
import { calculate, money } from '../lib/calculations';

export function ItemEditor({
  items,
  currency,
  defaultTax,
  onChange,
}: {
  items: Item[];
  currency: string;
  defaultTax: number;
  onChange: (items: Item[]) => void;
}) {
  const totals = calculate(items, currency);
  function update(id: string, patch: Partial<Item>) {
    onChange(items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }
  function move(index: number, delta: number) {
    const next = [...items];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    onChange(next);
  }
  return (
    <section className="panel form-section">
      <div className="section-heading">
        <div>
          <h2>
            <span className="section-index">03</span>Quotation items
          </h2>
          <p>Discount and tax are percentages. Tax applies after discount.</p>
        </div>
        <span className="count-label">
          {items.length} {items.length === 1 ? 'item' : 'items'}
        </span>
      </div>
      <div className="items-list">
        {items.map((item, index) => (
          <div className="item-card" key={item.id} data-testid="item-row">
            <div className="item-card-heading">
              <strong>Item {String(index + 1).padStart(2, '0')}</strong>
              <div className="row-actions">
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Move item ${index + 1} up`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ChevronUp size={16} />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Move item ${index + 1} down`}
                  disabled={index === items.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ChevronDown size={16} />
                </button>
                <button
                  type="button"
                  className="icon-button danger"
                  aria-label={`Delete item ${index + 1}`}
                  disabled={items.length === 1}
                  onClick={() => onChange(items.filter((i) => i.id !== item.id))}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
            <div className="item-name-grid">
              <label className="field">
                <span>Item *</span>
                <input
                  aria-label={`Item ${index + 1} name`}
                  required
                  maxLength={250}
                  placeholder="Item or service name"
                  value={item.name}
                  onChange={(e) => update(item.id, { name: e.target.value })}
                />
              </label>
              <label className="field">
                <span>Description</span>
                <textarea
                  rows={1}
                  aria-label={`Item ${index + 1} description`}
                  maxLength={10000}
                  placeholder="Details, scope, or specifications"
                  value={item.description}
                  onChange={(e) => update(item.id, { description: e.target.value })}
                />
              </label>
            </div>
            <div className="item-numbers">
              {(
                [
                  { key: 'quantity', label: 'Quantity', max: 10000, step: '0.001' },
                  { key: 'unitPrice', label: 'Unit price', max: MAX_UNIT_PRICE, step: '0.0001' },
                  { key: 'discount', label: 'Discount %', max: 100, step: '0.01' },
                  { key: 'tax', label: 'Tax %', max: 100, step: '0.01' },
                ] as const
              ).map((field) => (
                <label className={`field item-${field.key}`} key={field.key}>
                  <span>{field.label}</span>
                  <input
                    type="number"
                    required
                    min={field.key === 'quantity' ? '0.001' : '0'}
                    max={field.max}
                    step={field.step}
                    aria-label={`Item ${index + 1} ${field.label.toLowerCase()}`}
                    value={item[field.key]}
                    onChange={(e) =>
                      update(item.id, {
                        [field.key]: e.target.value === '' ? 0 : Number(e.target.value),
                      })
                    }
                  />
                </label>
              ))}
              <label className="field item-unit">
                <span>Unit</span>
                <input
                  aria-label={`Item ${index + 1} unit`}
                  maxLength={30}
                  value={item.unit}
                  onChange={(e) => update(item.id, { unit: e.target.value })}
                />
              </label>
              <div className="item-total">
                <span>Total</span>
                <strong>{money(totals.lines[index].total, currency)}</strong>
              </div>
            </div>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="btn add-item"
        disabled={items.length >= 500}
        onClick={() => onChange([...items, newItem(defaultTax)])}
      >
        <Plus size={17} />
        Add Item
      </button>
    </section>
  );
}
