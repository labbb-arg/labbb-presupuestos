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
      setError('Check your email, currency code, and tax rate (0–100%).');
      return;
    }
    if (commit({ ...data, business: parsedBusiness.data, preferences: parsedPreferences.data })) {
      baseline.current = JSON.stringify([business, preferences]);
      setError('');
      refresh((v) => v + 1);
      notify('Settings saved. Defaults apply to new quotations.');
    }
  }
  async function uploadLogo(file?: File) {
    if (!file) return;
    setError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 500000) {
      setError('Choose a PNG, JPEG, or WebP image smaller than 500 KB.');
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      if (bitmap.width > 4096 || bitmap.height > 4096) {
        bitmap.close();
        throw new Error('Logo dimensions must be 4096 × 4096 or smaller.');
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
      setError('Could not read the logo. Use a valid image up to 4096 × 4096 pixels.');
    }
    if (logoInput.current) logoInput.current.value = '';
  }
  return (
    <>
      <form onSubmit={save}>
        <PageHeader
          eyebrow="MAKE IT YOURS"
          title="Settings"
          description="Your business details and defaults for a faster next quotation."
        >
          <button className="btn btn-primary" type="submit">
            <Save size={18} />
            Save settings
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
                  Business information
                </h2>
              </div>
              <div className="logo-upload">
                <div className="logo-box">
                  {business.logo ? (
                    <img src={business.logo} alt="Business logo preview" />
                  ) : (
                    <Image size={28} />
                  )}
                </div>
                <div>
                  <strong>Business logo</strong>
                  <p>PNG, JPEG, or WebP · up to 500 KB</p>
                  <div className="flex gap-2">
                    <button
                      className="btn btn-small"
                      type="button"
                      onClick={() => logoInput.current?.click()}
                    >
                      <Upload size={15} />
                      Upload logo
                    </button>
                    {business.logo && (
                      <button
                        className="btn btn-small"
                        type="button"
                        onClick={() => setBusiness((b) => ({ ...b, logo: '' }))}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    className="sr-only"
                    tabIndex={-1}
                    aria-label="Upload business logo"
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
                    { key: 'name', label: 'Business name', placeholder: 'Your Business Name' },
                    { key: 'email', label: 'Business email', placeholder: 'hello@example.com' },
                    { key: 'phone', label: 'Business phone', placeholder: 'Phone number' },
                    { key: 'website', label: 'Website', placeholder: 'example.com' },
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
                <Field label="Business address" className="span-2">
                  <textarea
                    rows={3}
                    maxLength={10000}
                    placeholder="Your business address"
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
                  Quotation preferences
                </h2>
              </div>
              <div className="form-grid cols-2">
                <Field label="Default currency" hint="ARS, USD, EUR, GBP, CNY, or a custom code.">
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
                <Field label="Default tax rate (%)">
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
                    { key: 'notes', label: 'Default notes' },
                    { key: 'paymentTerms', label: 'Default payment terms' },
                    { key: 'terms', label: 'Default terms & conditions' },
                    { key: 'deliveryTerms', label: 'Default delivery / service terms' },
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
                      <strong>{template === 'modern' ? 'Modern' : 'Classic'}</strong>
                      <small>
                        {template === 'modern'
                          ? 'Crisp blue accents and a clean layout.'
                          : 'Traditional typography and understated rules.'}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
            </section>
          </div>
          <aside className="settings-note">
            <div className="eyebrow">A CONSISTENT IMPRESSION</div>
            <h2>
              Set up once.
              <br />
              Quote with confidence.
            </h2>
            <p>Your business details and preferences are used for new quotations.</p>
            <p>
              Existing quotations keep their original business details, so your history stays
              intact.
            </p>
            <div className="note-divider" />
            <strong>No account required.</strong>
            <p>Everything stays in this browser. Use JSON backups to take your work with you.</p>
          </aside>
        </div>
      </form>
      <DataTools onImported={onImported} />
    </>
  );
}
