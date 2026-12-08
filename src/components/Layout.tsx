import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { FileText, LayoutDashboard, Settings, Plus, HardDrive, X } from 'lucide-react';
import { useStore } from '../store';

export function Layout() {
  const { notice, notify, storageError } = useStore();
  const location = useLocation();
  const current = location.pathname.startsWith('/settings')
    ? 'Configuración'
    : location.pathname.startsWith('/quotations')
      ? 'Presupuestos'
      : 'Inicio';
  return (
    <div className="app-shell">
      <button
        className="skip-link no-print"
        onClick={() => document.getElementById('main-content')?.focus()}
      >
        Ir al contenido
      </button>
      <aside className="sidebar no-print">
        <Link className="brand" to="/">
          <span className="brand-mark">
            <FileText size={24} />
          </span>
          <span>
            Labbb<span className="brand-sub">PRESUPUESTOS</span>
          </span>
        </Link>
        <div className="nav-caption">ESPACIO DE TRABAJO</div>
        <nav aria-label="Navegación principal">
          <NavLink to="/" end>
            <LayoutDashboard size={19} />
            Inicio
          </NavLink>
          <NavLink to="/quotations">
            <FileText size={19} />
            Presupuestos
          </NavLink>
          <NavLink to="/settings">
            <Settings size={19} />
            Configuración
          </NavLink>
        </nav>
        <div className="sidebar-bottom">
          <div className="local-label">
            <HardDrive size={17} />
            <strong>Guardado local</strong>
          </div>
          <p>
            Tus presupuestos, en este navegador.
            <br />
            Creá respaldos desde Configuración.
          </p>
          <span className="version-label">Labbb Presupuestos · v1.0</span>
        </div>
      </aside>
      <div className="main-shell">
        <div className="topbar no-print">
          <span className="breadcrumb">
            Inicio <span>/</span> <strong>{current}</strong>
          </span>
          <Link className="btn btn-small" to="/quotations/new">
            <Plus size={16} />
            Nuevo presupuesto
          </Link>
        </div>
        <main id="main-content" className="main-content" tabIndex={-1}>
          {storageError && (
            <div className="alert alert-error no-print" role="alert">
              {storageError} <Link to="/settings">Abrir configuración</Link>
            </div>
          )}
          <Outlet />
        </main>
        <footer className="app-footer no-print">
          <span>Presupuestos simples para tu negocio.</span>
          <span>Guardado en tu dispositivo</span>
        </footer>
      </div>
      {notice && (
        <div className="toast no-print" role="status">
          <span>{notice}</span>
          <button aria-label="Cerrar notificación" onClick={() => notify('')}>
            <X size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
