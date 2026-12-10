import { databaseSchema, type Database, type Quotation } from '../types';

export type ImportChoice = 'keep' | 'incoming';
export type ImportChoices = Record<string, ImportChoice>;
export function planQuotationImport(current: Database, incoming: Database, choices: ImportChoices = {}) {
  const local = new Map(current.quotations.map(q => [q.id, q]));
  const conflicts = incoming.quotations.filter(q => {
    const old = local.get(q.id);
    return old && JSON.stringify(old) !== JSON.stringify(q);
  }).map(q => ({ local: local.get(q.id)!, incoming: q }));
  const unresolved = conflicts.filter(c => !['keep', 'incoming'].includes(choices[c.incoming.id]));
  const selected = new Map(local);
  let added = 0, identical = 0, kept = 0, replaced = 0;
  for (const q of incoming.quotations) {
    const old = local.get(q.id);
    if (!old) { selected.set(q.id, q); added++; }
    else if (JSON.stringify(old) === JSON.stringify(q)) identical++;
    else if (choices[q.id] === 'incoming') { selected.set(q.id, q); replaced++; }
    else kept++;
  }
  const used = new Set<string>();
  const renumbered: { id: string; original: string; assigned: string }[] = [];
  const reserved = new Set([...selected.values()].map(q => q.number.toLowerCase()));
  const quotations: Quotation[] = [];
  // Existing numbers take precedence; changed versions and new records follow.
  const ordered = [...selected.values()].sort((a,b) => Number(local.has(b.id) && choices[b.id] !== 'incoming') - Number(local.has(a.id) && choices[a.id] !== 'incoming'));
  for (const q of ordered) {
    let number = q.number;
    if (used.has(number.toLowerCase())) {
      let index = 1;
      do { number = q.number.slice(0, 44) + '-IMP-' + index++; }
      while (used.has(number.toLowerCase()) || reserved.has(number.toLowerCase()));
      renumbered.push({ id: q.id, original: q.number, assigned: number });
    }
    used.add(number.toLowerCase());
    quotations.push(number === q.number ? q : { ...q, number });
  }
  const counters = { ...current.counters };
  for (const q of quotations) {
    const m = q.number.match(/^QT-(\d{4})-(\d+)$/i);
    if (m) {
      const n = Number(m[2]);
      if (!Number.isSafeInteger(n) || n > 99999999) throw new Error('La numeración importada supera el límite permitido.');
      counters[m[1]] = Math.max(counters[m[1]] || 0, n);
    }
  }
  const data = databaseSchema.parse({ ...current, quotations, counters });
  return { data, conflicts, unresolved, renumbered, added, identical, kept, replaced };
}
