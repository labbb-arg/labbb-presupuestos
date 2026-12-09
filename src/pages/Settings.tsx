import { useRef, useState, type FormEvent } from 'react';
import { Building2, SlidersHorizontal, Save, Upload, Image } from 'lucide-react';
import { useStore } from '../store';
import { businessSchema, preferencesSchema, type Business, type Preferences } from '../types';
import { Field, PageHeader, useUnsavedChanges } from '../components/ui';
import { DataTools } from '../components/DataTools';

export function Settings() {
  const [importVersion, setImportVersion] = useState(0);
  return <SettingsForm key={importVersion} onImported={() => setImportVersion((v) => v + 1)} />;
}
function SettingsForm({ onImported }: { onImported: () => void }) {
  const { data, commit, notify } = useStore();
  const [business, setBusiness] = useState<Business>(data.business);
  const [preferences, setPreferences] = useState<Preferences>(data.preferences);
  const [error, setError] = useState('');
  const baseline = useRef(JSON.stringify([data.business, data.preferences]));
  const logoInput = useRef<HTMLInputElement>(null);
  const [, refresh] = useState(0);
  useUnsavedChanges(JSON.stringify([business, preferences]) !== baseline.current);
  function save(event: FormEvent) {
    event.preventDefault();
    const parsedBusiness = businessSchema.safeParse(business);
    const parsedPreferences = preferencesSchema.safeParse(preferences);
    if (!parsedBusiness.success || !parsedPreferences.success) {
      setError('Revisá el correo, el código de moneda y el impuesto (0–100 %).');
      return;
    }
    if (commit({ ...data, business: parsedBusiness.data, preferences: parsedPreferences.data })) {
      baseline.current = JSON.stringify([business, preferences]);
      setError('');
      refresh((v) => v + 1);
      notify('Configuración guardada. Los cambios se aplican a los nuevos presupuestos.');
    }
  }
  async function uploadLogo(file?: File) {
    if (!file) return;
    setError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 500000) {
      setError('Elegí una imagen PNG, JPEG o WebP de hasta 500 KB.');
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      if (bitmap.width > 4096 || bitmap.height > 4096) {
        bitmap.close();
        throw new Error('El logo debe medir hasta 4096 × 4096 píxeles.');
      }
      bitmap.close();
      const encoded = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      setBusiness((b) => ({ ...b, logo: encoded }));
    } catch {
      setError('No se pudo leer el logo. Usá una imagen válida de hasta 4096 × 4096 píxeles.');
    }
    if (logoInput.current) logoInput.current.value = '';
  }
  return (
    <>
      <form onSubmit={save}>
        <PageHeader
          eyebrow="PERSONALIZÁ TU NEGOCIO"
          title="Configuración"
          description="Configurá los datos de tu negocio y agiliza tus próximos presupuestos."
        >
          <button className="btn btn-primary" type="submit">
            <Save size={18} />
            Guardar configuración
          </button>
        </PageHeader>
        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}
        <div className="settings-layout">
          <div className="settings-main">
            <section className="panel form-section">
              <div className="section-heading">
                <h2>
                  <Building2 size={20} />
                  Datos del negocio
                </h2>
              </div>
              <div className="logo-upload">
                <div className="logo-box">
                  {business.logo ? (
                    <img src={business.logo} alt="Vista previa del logo" />
                  ) : (
                    <Image size={28} />
                  )}
                </div>
                <div>
                  <strong>Logo del negocio</strong>
                  <p>PNG, JPEG o WebP · hasta 500 KB</p>
                  <div className="flex gap-2">
                    <button
                      className="btn btn-small"
                      type="button"
                      onClick={() => logoInput.current?.click()}
                    >
                      <Upload size={15} />
                      Cargar logo
                    </button>
                    {business.logo && (
                      <button
                        className="btn btn-small"
                        type="button"
                        onClick={() => setBusiness((b) => ({ ...b, logo: '' }))}
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                  <input
                    className="sr-only"
                    tabIndex={-1}
                    aria-label="Cargar logo del negocio"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    ref={logoInput}
                    onChange={(e) => void uploadLogo(e.target.files?.[0])}
                  />
                </div>
              </div>
              <div className="form-grid cols-2">
                {(
                  [
                    { key: 'name', label: 'Nombre del negocio', placeholder: 'Nombre de tu negocio' },
                    { key: 'email', label: 'Correo del negocio', placeholder: 'hello@example.com' },
                    { key: 'phone', label: 'Teléfono del negocio', placeholder: 'Número de teléfono' },
                    { key: 'website', label: 'Sitio web', placeholder: 'example.com' },
                  ] as const
                ).map((f) => (
                  <Field key={f.key} label={f.label}>
                    <input
                      type={f.key === 'email' ? 'email' : f.key === 'phone' ? 'tel' : 'text'}
                      maxLength={250}
                      placeholder={f.placeholder}
                      value={business[f.key]}
                      onChange={(e) => setBusiness((b) => ({ ...b, [f.key]: e.target.value }))}
                    />
                  </Field>
                ))}
                <Field label="Dirección del negocio" className="span-2">
                  <textarea
                    rows={3}
                    maxLength={10000}
                    placeholder="Dirección de tu negocio"
                    value={business.address}
                    onChange={(e) => setBusiness((b) => ({ ...b, address: e.target.value }))}
                  />
                </Field>
              </div>
            </section>
            <section className="panel form-section">
              <div className="section-heading">
                <h2>
                  <SlidersHorizontal size={20} />
                  Preferencias de presupuestos
                </h2>
              </div>
              <div className="form-grid cols-2">
                <Field label="Moneda predeterminada" hint="ARS, USD, EUR, GBP, CNY o un código personalizado.">
                  <input
                    required
                    maxLength={8}
                    pattern="[A-Z0-9]{1,8}"
                    list="default-currencies"
                    value={preferences.currency}
                    onChange={(e) =>
                      setPreferences((p) => ({ ...p, currency: e.target.value.toUpperCase() }))
                    }
                  />
                  <datalist id="default-currencies">
                    {['ARS', 'USD', 'EUR', 'GBP', 'CNY'].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </datalist>
                </Field>
                <Field label="Impuesto predeterminado (%)">
                  <input
                    type="number"
                    required
                    min="0"
                    max="100"
                    step="0.01"
                    value={preferences.taxRate}
                    onChange={(e) =>
                      setPreferences((p) => ({ ...p, taxRate: Number(e.target.value) }))
                    }
                  />
                </Field>
                {(
                  [
                    { key: 'notes', label: 'Notas predeterminadas' },
                    { key: 'paymentTerms', label: 'Condiciones de pago predeterminadas' },
                    { key: 'terms', label: 'Términos y condiciones predeterminados' },
                    { key: 'deliveryTerms', label: 'Condiciones de entrega o servicio predeterminadas' },
                  ] as const
                ).map((f) => (
                  <Field key={f.key} label={f.label}>
                    <textarea
                      rows={4}
                      maxLength={10000}
                      value={preferences[f.key]}
                      onChange={(e) => setPreferences((p) => ({ ...p, [f.key]: e.target.value }))}
                    />
                  </Field>
                ))}
              </div>
              <div className="template-options">
                {(['modern', 'classic'] as const).map((template) => (
                  <label
                    className={`template-option ${preferences.template === template ? 'active' : ''}`}
                    key={template}
                  >
                    <input
                      type="radio"
                      name="default-template"
                      value={template}
                      checked={preferences.template === template}
                      onChange={() => setPreferences((p) => ({ ...p, template }))}
                    />
                    <span>
                      <strong>{template === 'modern' ? 'Moderna' : 'Clásica'}</strong>
                      <small>
                        {template === 'modern'
                          ? 'Detalles en azul y una composición limpia.'
                          : 'Tipografía tradicional y líneas discretas.'}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
            </section>
          </div>
          <aside className="settings-note">
            <div className="eyebrow">UNA IMAGEN CONSISTENTE</div>
            <h2>
              Configurá una vez.
              <br />
              Presupuestá con confianza.
            </h2>
            <p>Los datos y preferencias de tu negocio se aplican a los nuevos presupuestos.</p>
            <p>
              Los presupuestos existentes conservan los datos originales del negocio.
            </p>
            <div className="note-divider" />
            <strong>Guardado en este navegador.</strong>
            <p>Los presupuestos se guardan localmente. Exportá respaldos JSON para conservarlos o trasladarlos a otro dispositivo.</p>
          </aside>
        </div>
      </form>
      <DataTools onImported={onImported} />
    </>
  );
}
