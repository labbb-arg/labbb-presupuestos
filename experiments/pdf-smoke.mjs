import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import pdfMake from 'pdfmake/build/pdfmake.js';
import fonts from 'pdfmake/build/vfs_fonts.js';
pdfMake.addVirtualFileSystem(fonts);
const rows = [['Concepto', 'Cantidad', 'Importe'], ...Array.from({length: 100}, (_, i) => [`Servicio ${i+1}: diseño y producción — descripción de prueba`, '1', 'ARS 1.500,00'])];
const definition = {
  pageSize: 'A4',
  pageMargins: [34, 40, 34, 40],
  content: [
    {text: 'Presupuesto de prueba — Ñandú', fontSize: 20, bold: true},
    {table: {headerRows: 1, widths: ['*', 55, 90], body: rows}},
    {text: 'Total: ARS 150.000,00', bold: true},
    {text: 'Seña solicitada: ARS 45.000,00'},
    {text: 'Saldo después de la seña: ARS 105.000,00'},
    {text: 'No válido como factura'}
  ]
};
const bytes = Buffer.from(await pdfMake.createPdf(definition).getBuffer());
assert.equal(bytes.subarray(0,5).toString(), '%PDF-');
assert.ok(bytes.length > 5000);
assert.ok((bytes.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length > 1);
await writeFile(new URL('./sample.pdf', import.meta.url), bytes);
console.log('PDF smoke passed:', bytes.length, 'bytes');
