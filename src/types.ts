import { z } from 'zod';
import Decimal from 'decimal.js';
import { fractionDigits } from './lib/calculations';

export const MAX_PAYMENT_MINOR_UNITS = 100_000_000_000_000;
export function maxPaymentAmount(currency: string) {
  return MAX_PAYMENT_MINOR_UNITS / 10 ** fractionDigits(currency);
}
function localToday() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}

export const MAX_UNIT_PRICE = 100_000_000;

const shortText = z.string().max(250);
const longText = z.string().max(10000);
const date = z.iso.date();
export const statuses = ['Draft', 'Sent', 'Accepted', 'Rejected', 'Expired'] as const;
export const currencySchema = z
  .string()
  .trim()
  .min(1)
  .max(8)
  .regex(/^[A-Z0-9]+$/, 'Usá entre 1 y 8 letras o números.');
const email = z.union([z.literal(''), z.email()]);
const logo = z
  .string()
  .max(700000)
  .refine(
    (v) => !v || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v),
    'Usá un logo PNG, JPEG o WebP.',
  );
export const businessSchema = z.object({
  name: shortText,
  email,
  phone: shortText,
  address: longText,
  website: shortText,
  logo,
});
export const preferencesSchema = z.object({
  currency: currencySchema,
  taxRate: z.number().min(0).max(100),
  paymentTerms: longText,
  notes: longText,
  terms: longText,
  deliveryTerms: longText,
  template: z.enum(['classic', 'modern']),
});
export const itemSchema = z.object({
  id: z.string().uuid(),
  name: shortText.trim().min(1, 'Cada ítem necesita un nombre.'),
  description: longText,
  quantity: z.number().positive().max(10000),
  unit: z.string().max(30),
  unitPrice: z.number().min(0).max(MAX_UNIT_PRICE),
  discount: z.number().min(0).max(100),
  tax: z.number().min(0).max(100),
});
export const quotationSchema = z
  .object({
    id: z.string().uuid(),
    number: z.string().trim().min(1).max(60),
    date,
    validUntil: date,
    currency: currencySchema,
    status: z.enum(statuses),
    customer: z.object({
      name: shortText.trim().min(1, 'Ingresá el nombre del cliente.'),
      email,
      address: longText,
      contact: shortText,
    }),
    items: z.array(itemSchema).min(1).max(500),
    advancePercent: z.number().min(0).max(100).optional(),
    receivedPayments: z.array(z.object({ id: z.string().uuid(), amount: z.number().positive().max(1e15), date, note: z.string().max(250) })).max(500).optional(),
    business: businessSchema,
    notes: longText,
    terms: longText,
    paymentTerms: longText,
    deliveryTerms: longText,
    template: z.enum(['classic', 'modern']),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .refine((q) => {
    const precision = fractionDigits(q.currency);
    const payments = q.receivedPayments ?? [];
    return payments.every(p => p.date <= localToday() && new Decimal(p.amount).decimalPlaces() <= precision)
      && payments.reduce((sum,p) => sum.plus(p.amount), new Decimal(0)).lte(maxPaymentAmount(q.currency));
  }, { path: ['receivedPayments'], message: 'Los cobros deben tener fecha no futura, precisión válida y respetar el límite acumulado de la moneda.' })
  .refine((q) => new Set((q.receivedPayments ?? []).map(p => p.id)).size === (q.receivedPayments ?? []).length, { message: 'Hay pagos duplicados.' })
  .refine((q) => q.validUntil >= q.date, {
    path: ['validUntil'],
    message: 'La fecha de vencimiento debe ser igual o posterior a la fecha de emisión.',
  })
  .refine(
    (q) => new Set(q.items.map((i) => i.id)).size === q.items.length,
    'Los identificadores de los ítems deben ser únicos.',
  );
export const databaseSchema = z
  .object({
    version: z.literal(1),
    revision: z.number().int().nonnegative(),
    quotations: z.array(quotationSchema).max(10000),
    business: businessSchema,
    preferences: preferencesSchema,
    counters: z.record(z.string().regex(/^\d{4}$/), z.number().int().nonnegative().max(99999999)),
  })
  .refine(
    (d) => new Set(d.quotations.map((q) => q.id)).size === d.quotations.length,
    'Hay identificadores de presupuestos duplicados.',
  )
  .refine(
    (d) => new Set(d.quotations.map((q) => q.number.toLowerCase())).size === d.quotations.length,
    'Hay números de presupuesto duplicados.',
  );

export type Business = z.infer<typeof businessSchema>;
export type Preferences = z.infer<typeof preferencesSchema>;
export type Quotation = z.infer<typeof quotationSchema>;
export type Item = z.infer<typeof itemSchema>;
export type Database = z.infer<typeof databaseSchema>;
export type Status = (typeof statuses)[number];
