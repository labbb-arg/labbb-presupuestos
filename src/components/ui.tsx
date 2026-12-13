import {
  Children,
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useLayoutEffect,
  type ReactElement,
  type ReactNode,
} from 'react';
import { useBlocker } from 'react-router-dom';
import { FileText, Plus, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Status } from '../types';
import { setEditorDirty } from '../lib/unsavedGuard';

export function PageHeader({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      <div className="header-actions">{children}</div>
    </header>
  );
}
export const statusLabels: Record<Status, string> = { Draft: 'Borrador', Sent: 'Enviado', Accepted: 'Aceptado', Rejected: 'Rechazado', Expired: 'Vencido' };

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`status status-${status.toLowerCase()}`}>
      <span />
      {statusLabels[status]}
    </span>
  );
}
export function Field({
  label,
  children,
  hint,
  className = '',
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id}>{label}</label>
      {Children.map(children, (child) =>
        isValidElement(child) && ['input', 'textarea', 'select'].includes(String(child.type))
          ? cloneElement(child as ReactElement<{ id: string; 'aria-describedby'?: string }>, {
              id,
              'aria-describedby': hint ? `${id}-hint` : undefined,
            })
          : child,
      )}
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}
export function EmptyState({ filtered = false }: { filtered?: boolean }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <FileText size={30} />
      </div>
      <h3>{filtered ? 'No hay presupuestos que coincidan' : 'Tu próximo presupuesto empieza acá'}</h3>
      <p>
        {filtered
          ? 'Probá con otra búsqueda o estado.'
          : 'Cargá tu cliente y los productos o servicios. Nosotros hacemos los cálculos.'}
      </p>
      {!filtered && (
        <Link className="btn btn-primary" to="/quotations/new">
          <Plus size={18} />
          Crear presupuesto
        </Link>
      )}
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <dialog
      ref={(node) => {
        if (node && !node.open) node.showModal();
      }}
      onCancel={onClose}
      aria-label={title}
      className="modal"
    >
      <div className="modal-heading">
        <h2>{title}</h2>
        <button className="icon-button" onClick={onClose} aria-label="Cerrar ventana">
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function useUnsavedChanges(dirty: boolean) {
  const id = useRef(Symbol('editor'));
  useLayoutEffect(() => {
    setEditorDirty(id.current, dirty);
    return () => setEditorDirty(id.current, false);
  }, [dirty]);
  const blocker = useBlocker(dirty);
  useEffect(() => {
    if (blocker.state === 'blocked') {
      if (window.confirm('¿Salir sin guardar los cambios?')) blocker.proceed();
      else blocker.reset();
    }
  }, [blocker]);
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);
}
