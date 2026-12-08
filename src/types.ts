import { z } from 'zod';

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
  .regex(/^[A-Z0-9]+$/, 'Use 1–8 letters or digits.');
const email = z.union([z.literal(''), z.email()]);
const logo = z
  .string()
  .max(700000)
  .refine(
    (v) => !v || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v),
    'Use a PNG, JPEG, or WebP logo.',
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
  name: shortText.trim().min(1, 'Each item needs a name.'),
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
      name: shortText.trim().min(1, 'Enter a customer name.'),
      email,
      address: longText,
      contact: shortText,
    }),
    items: z.array(itemSchema).min(1).max(500),
    business: businessSchema,
    notes: longText,
    terms: longText,
    paymentTerms: longText,
    deliveryTerms: longText,
    template: z.enum(['classic', 'modern']),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .refine((q) => q.validUntil >= q.date, {
    path: ['validUntil'],
    message: 'Valid until must be on or after the quote date.',
  })
  .refine(
    (q) => new Set(q.items.map((i) => i.id)).size === q.items.length,
    'Item IDs must be unique.',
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
    'Duplicate quotation IDs.',
  )
  .refine(
    (d) => new Set(d.quotations.map((q) => q.number.toLowerCase())).size === d.quotations.length,
    'Duplicate quotation numbers.',
  );

export type Business = z.infer<typeof businessSchema>;
export type Preferences = z.infer<typeof preferencesSchema>;
export type Quotation = z.infer<typeof quotationSchema>;
export type Item = z.infer<typeof itemSchema>;
export type Database = z.infer<typeof databaseSchema>;
export type Status = (typeof statuses)[number];
