import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import ReactDOM from 'react-dom/client';
import { createHashRouter, RouterProvider, Link } from 'react-router-dom';
import { StoreProvider } from './store';
import { ActivationGate } from './components/ActivationGate';
import { LicenseAdmin } from './components/LicenseAdmin';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { Quotations } from './pages/Quotations';
import { QuoteEditor } from './pages/QuoteEditor';
import { QuotePreview } from './pages/QuotePreview';
import { Settings } from './pages/Settings';
import './styles.css';

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(_error: Error, _info: ErrorInfo) {
    /* Keep customer data out of logs. */
  }
  render() {
    return this.state.failed ? (
      <div className="fatal-error">
        <h1>Ocurrió un problema</h1>
        <p>Intentá recargar la página. No borres los datos del navegador sin un respaldo.</p>
        <button className="btn" onClick={() => location.reload()}>
          Recargar página
        </button>
      </div>
    ) : (
      this.props.children
    );
  }
}
const router = createHashRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Dashboard /> },
      { path: '/quotations', element: <Quotations /> },
      { path: '/quotations/new', element: <QuoteEditor /> },
      { path: '/quotations/:id/edit', element: <QuoteEditor /> },
      { path: '/quotations/:id', element: <QuotePreview /> },
      { path: '/settings', element: <Settings /> },
      {
        path: '*',
        element: (
          <div className="empty-state">
            <h1>Página no encontrada</h1>
            <Link to="/" className="btn">
              Volver al inicio
            </Link>
          </div>
        ),
      },
    ],
  },
]);
// Existing public demo remains ungated. Commercial builds must explicitly use --mode commercial.
const AppRoot = () => <StoreProvider><RouterProvider router={router} /></StoreProvider>;
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      {import.meta.env.MODE === 'commercial' ? (location.pathname === '/admin/' || location.pathname === '/admin' ? <LicenseAdmin /> : <ActivationGate><AppRoot /></ActivationGate>) : <AppRoot />}
    </ErrorBoundary>
  </React.StrictMode>,
);
