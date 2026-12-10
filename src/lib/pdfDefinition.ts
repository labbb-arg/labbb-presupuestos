import type { Quotation } from '../types';
import { calculate, calculateAdvance, money } from './calculations';
import { displayDate } from './quotations';

export function pdfDefinition(q: Quotation, logo?: string) {
  const t = calculate(q.items, q.currency);
  const m = (n: number, unit = false) => money(n, q.currency, unit);
  const classic = q.template === 'classic';
  const ink = classic ? '#242a30' : '#20314e';
  const advance = q.advancePercent ? calculateAdvance(q.items, q.currency, q.advancePercent) : null;
  const body = [
    ['Ítem / Descripción', 'Cantidad', 'Precio unitario', 'Desc. %', 'Imp. %', 'Total'].map(text => ({ text, bold: true, color: classic ? ink : '#ffffff', ...(classic ? {} : { fillColor: ink }) })),
    ...q.items.map((item, i) => [
      { text: [ { text: item.name, bold: true }, item.description ? '\n' + item.description : '' ] },
      { text: item.quantity.toLocaleString('es-AR', {maximumFractionDigits: 3}) + ' ' + item.unit },
      { text: m(item.unitPrice, true), alignment: 'right' },
      { text: item.discount.toLocaleString('es-AR') },
      { text: item.tax.toLocaleString('es-AR') },
      { text: m(t.lines[i].total), alignment: 'right' },
    ]),
  ];
  const totals = [
    ['Subtotal', m(t.subtotal)], ['Descuento', m(t.discount)], ['Impuesto', m(t.tax)], ['Total final', m(t.total)],
    ...(advance ? [['Seña solicitada (' + q.advancePercent + ' %)', m(advance.advance)], ['Saldo después de la seña', m(advance.balance)]] : []),
  ];
  const content = [
    ...(logo ? [{ image: logo, fit: [130, 70], margin: [0, 0, 0, 10] }] : []),
    { text: q.business.name || 'Nombre de tu negocio', fontSize: 18, bold: true, color: ink },
    { text: [q.business.address, q.business.email, q.business.phone, q.business.website].filter(Boolean).join('\n'), margin: [0, 4, 0, 12] },
    { text: 'PRESUPUESTO ' + q.number, fontSize: 18, bold: true, color: ink },
    { text: ['Preparado para: ' + q.customer.name, q.customer.contact, q.customer.email, q.customer.address, 'Emisión: ' + displayDate(q.date), 'Válido hasta: ' + displayDate(q.validUntil), 'Moneda: ' + q.currency].filter(Boolean).join('\n'), margin: [0, 8, 0, 12] },
    { table: { headerRows: 1, widths: ['*', 48, 72, 32, 32, 76], body }, layout: classic ? 'lightHorizontalLines' : 'headerLineOnly', fontSize: 8 },
    { table: { widths: ['*', 120], body: totals.map(([label,value]) => [{text: label, bold: label === 'Total final'}, {text: value, alignment: 'right', bold: label === 'Total final'}]) }, layout: 'noBorders', margin: [0, 12, 0, 12] },
    ...([['Notas', q.notes], ['Condiciones de pago', q.paymentTerms], ['Condiciones de entrega o servicio', q.deliveryTerms], ['Términos y condiciones', q.terms]]).filter(([, value]) => value).flatMap(([label,value]) => [{text: label, bold: true, margin: [0, 8, 0, 3]}, {text: value}]),
    { text: 'Firma autorizada: ____________________    Aceptación del cliente: ____________________', margin: [0, 22, 0, 12] },
    { text: 'No válido como factura', fontSize: 8, color: ink },
  ];
  return { pageSize: 'A4', pageMargins: [34, 40, 34, 40], defaultStyle: { font: 'Roboto', fontSize: 10, color: ink }, content };
}
