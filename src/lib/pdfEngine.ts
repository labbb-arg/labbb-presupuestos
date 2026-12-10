import type { Quotation } from '../types';
import { pdfDefinition } from './pdfDefinition';

type PdfEngine = {
  addVirtualFileSystem(fonts: unknown): void;
  createPdf(definition: unknown): { getBlob(): Promise<Blob> };
};
let engine: Promise<PdfEngine> | undefined;
function loadEngine() {
  if (!engine) engine = Promise.all([
    import('pdfmake/build/pdfmake.js'),
    import('pdfmake/build/vfs_fonts.js'),
  ]).then(([pdf, fonts]) => {
    const instance = pdf.default as PdfEngine;
    instance.addVirtualFileSystem(fonts.default);
    return instance;
  }).catch(error => { engine = undefined; throw error; });
  return engine;
}
async function normalizeLogo(data: string): Promise<string | undefined> {
  if (!data) return undefined;
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(data)) throw new Error('El logo no es válido.');
  const image = new Image();
  image.src = data;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('No se pudo leer el logo.');
  const ratio = Math.min(1, 600 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo preparar el logo.');
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}
export async function quotationPdf(q: Quotation): Promise<File> {
  const [pdf, logo] = await Promise.all([loadEngine(), normalizeLogo(q.business.logo)]);
  const blob = await pdf.createPdf(pdfDefinition(q, logo)).getBlob();
  const filename = 'Presupuesto-' + (q.number.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0,60) || 'documento') + '.pdf';
  return new File([blob], filename, {type:'application/pdf'});
}
