import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import type { Quotation } from '../types';
import { quotationMessage, whatsappUrl } from '../lib/sharing';
import { Modal } from './ui';

export function QuoteShare({ quote }: { quote: Quotation }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  return <>
    <button className="btn" type="button" onClick={() => { setMessage(quotationMessage(quote)); setNotice(''); setOpen(true); }}>
      <MessageCircle size={17} /> Compartir por WhatsApp
    </button>
    {open && <Modal title="Compartir presupuesto" onClose={() => setOpen(false)}>
      <p>Revisá el texto antes de abrir WhatsApp. Elegí el destinatario y adjuntá manualmente el PDF guardado. Abrir WhatsApp no confirma el envío.</p>
      <label className="field"><span>Mensaje para el cliente</span>
        <textarea aria-label="Mensaje para el cliente" rows={9} maxLength={2000} value={message} onChange={e => setMessage(e.target.value)} />
      </label>
      {notice && <p role="status">{notice}</p>}
      <div className="modal-actions">
        <button type="button" className="btn" onClick={async () => {
          try { await navigator.clipboard.writeText(message); setNotice('Mensaje copiado.'); }
          catch { setNotice('No se pudo copiar automáticamente. Seleccioná el texto y copialo manualmente.'); }
        }}>Copiar mensaje</button>
        {message.trim() && <a className="btn btn-primary" href={whatsappUrl(message)} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Abrir WhatsApp</a>}
      </div>
    </Modal>}
  </>;
}
