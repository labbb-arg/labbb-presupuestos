import { useEffect, useRef, useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import type { Quotation } from '../types';
import { quotationPdf } from '../lib/pdfEngine';

export function PdfActions({ quote }: { quote: Quotation }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  async function prepare(download: boolean) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      const result = file ?? await quotationPdf(quote);
      if (!active.current) return;
      setFile(result);
      if (download) {
        const url = URL.createObjectURL(result);
        const a = document.createElement('a');
        a.href = url;
        a.download = result.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        setNotice('PDF preparado para descargar. Revisá las descargas de tu dispositivo.');
      } else {
        setNotice('PDF preparado. Elegí Compartir archivo si tu dispositivo lo permite, o descargalo.');
      }
    } catch {
      if (active.current) setNotice('No se pudo generar el PDF. Podés usar Imprimir o guardar PDF como alternativa.');
    } finally {
      if (active.current) setBusy(false);
    }
  }
  function canShare() {
    try { return !!file && typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] }); }
    catch { return false; }
  }
  async function share() {
    if (!file || !canShare()) return;
    try {
      await navigator.share({ files: [file], title: 'Presupuesto' });
      if (active.current) setNotice('El menú de compartir finalizó. Esto no confirma que el cliente recibió el archivo.');
    } catch (error) {
      if (active.current) setNotice(error instanceof DOMException && error.name === 'AbortError' ? 'Compartir cancelado.' : 'No se pudo compartir. Descargá el PDF y adjuntalo manualmente.');
    }
  }
  return <div className="no-print">
    <div className="header-actions">
      <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void prepare(true)}><Download size={17}/> Descargar PDF</button>
      {!file && <button className="btn" type="button" disabled={busy} onClick={() => void prepare(false)}><Share2 size={17}/> Preparar para compartir</button>}
      {file && canShare() && <button className="btn" type="button" onClick={() => void share()}><Share2 size={17}/> Compartir archivo</button>}
      {file && !canShare() && <p>Tu navegador no permite compartir archivos directamente. Descargá el PDF y adjuntalo en WhatsApp.</p>}
    </div>
    {busy && <p role="status">Generando PDF…</p>}
    {notice && <p role="status">{notice}</p>}
  </div>;
}
