import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { FileText, LayoutDashboard, Settings, Plus, HardDrive, X } from 'lucide-react';
import { useStore } from '../store';

export function Layout() {
  const { notice, notify, storageError } = useStore();
  const location = useLocation();
  const current = location.pathname.startsWith('/settings')
    ? 'Settings'
    : location.pathname.startsWith('/quotations')
      ? 'Quotations'
      : 'Overview';
  return (
    <div className="app-shell">
      <button
        className="skip-link no-print"
        onClick={() => document.getElementById('main-content')?.focus()}
      >
        Skip to content
      </button>
      <aside className="sidebar no-print">
        <Link className="brand" to="/">
          <span className="brand-mark">
            <FileText size={24} />
          </span>
          <span>
            Quotation<span className="brand-sub">MANAGER</span>
          </span>
        </Link>
        <div className="nav-caption">WORKSPACE</div>
        <nav aria-label="Main navigation">
          <NavLink to="/" end>
            <LayoutDashboard size={19} />
            Dashboard
          </NavLink>
          <NavLink to="/quotations">
            <FileText size={19} />
            Quotations
          </NavLink>
          <NavLink to="/settings">
            <Settings size={19} />
            Settings
          </NavLink>
        </nav>
        <div className="sidebar-bottom">
          <div className="local-label">
            <HardDrive size={17} />
            <strong>Made to stay local</strong>
          </div>
          <p>
            Your quotations, on this browser.
            <br />
            Back up anytime in Settings.
          </p>
          <span className="version-label">Quotation Manager · v1.0</span>
        </div>
      </aside>
      <div className="main-shell">
        <div className="topbar no-print">
          <span className="breadcrumb">
            Workspace <span>/</span> <strong>{current}</strong>
          </span>
          <Link className="btn btn-small" to="/quotations/new">
            <Plus size={16} />
            New quotation
          </Link>
        </div>
        <main id="main-content" className="main-content" tabIndex={-1}>
          {storageError && (
            <div className="alert alert-error no-print" role="alert">
              {storageError} <Link to="/settings">Open Settings</Link>
            </div>
          )}
          <Outlet />
        </main>
        <footer className="app-footer no-print">
          <span>Simple quotations. Clear business.</span>
          <span>Stored on your device</span>
        </footer>
      </div>
      {notice && (
        <div className="toast no-print" role="status">
          <span>{notice}</span>
          <button aria-label="Dismiss notification" onClick={() => notify('')}>
            <X size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
