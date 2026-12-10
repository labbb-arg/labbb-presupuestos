import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function createQuote(page: Page, name = 'Example Customer') {
  await page.goto('/#/quotations/new');
  await page.getByLabel('Nombre del cliente *', { exact: true }).fill(name);
  await page.getByLabel('Ítem 1 nombre', { exact: true }).fill('Example Item');
  await page.getByLabel('Ítem 1 precio unitario', { exact: true }).fill('100');
  await page.getByRole('button', { name: 'Guardar y previsualizar', exact: true }).first().click();
  await expect(page.getByRole('article', { name: 'Documento del presupuesto' })).toBeVisible();
}

test('complete quotation lifecycle: calculate, save, reload, edit, duplicate, search, filter, sort, delete', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Inicio', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Crear presupuesto' }).first().click();
  await page.getByLabel('Nombre del cliente *', { exact: true }).fill('Example Customer');
  await page.getByLabel('Correo del cliente', { exact: true }).fill('customer@example.com');
  await page.getByLabel('Ítem 1 nombre', { exact: true }).fill('Example Item');
  await page.getByLabel('Ítem 1 cantidad', { exact: true }).fill('3');
  await page.getByLabel('Ítem 1 precio unitario', { exact: true }).fill('19.99');
  await page.getByLabel('Ítem 1 descuento %', { exact: true }).fill('10');
  await page.getByLabel('Ítem 1 impuesto %', { exact: true }).fill('20');
  await expect(page.getByTestId('grand-total')).toContainText('64,76');
  await page.getByRole('button', { name: 'Agregar ítem', exact: true }).click();
  await page.getByLabel('Ítem 2 nombre', { exact: true }).fill('Example Service');
  await page.getByLabel('Ítem 2 cantidad', { exact: true }).fill('2');
  await page.getByLabel('Ítem 2 precio unitario', { exact: true }).fill('50');
  await expect(page.getByTestId('grand-total')).toContainText('164,76');
  await page.getByRole('button', { name: 'Subir ítem 2', exact: true }).click();
  await expect(page.getByLabel('Ítem 1 nombre', { exact: true })).toHaveValue('Example Service');
  await page.getByRole('button', { name: 'Guardar y previsualizar', exact: true }).first().click();
  await expect(page.getByTestId('grand-total')).toContainText('164,76');
  const originalNumber = await page.locator('h1').innerText();
  await page.reload();
  await expect(page.getByTestId('grand-total')).toContainText('164,76');
  await page.getByRole('link', { name: 'Editar presupuesto', exact: true }).click();
  await page.getByLabel('Ítem 1 cantidad', { exact: true }).fill('3');
  await expect(page.getByTestId('grand-total')).toContainText('214,76');
  await page.getByRole('button', { name: 'Guardar y previsualizar', exact: true }).first().click();
  await page.getByLabel('Estado del presupuesto', { exact: true }).selectOption('Accepted');
  await expect(page.locator('.preview-status .status')).toHaveText('Aceptado');
  await page.getByRole('button', { name: 'Duplicar', exact: true }).click();
  await expect(page.getByLabel('Número de presupuesto *', { exact: true })).not.toHaveValue(originalNumber);
  await expect(page.getByLabel('Estado', { exact: true })).toHaveValue('Draft');
  await page.getByLabel('Nombre del cliente *', { exact: true }).fill('Example Customer Two');
  await page.getByRole('button', { name: 'Guardar y previsualizar', exact: true }).first().click();
  await page.getByRole('navigation').getByRole('link', { name: 'Presupuestos', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await page.getByLabel('Buscar presupuestos', { exact: true }).fill('Customer Two');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByLabel('Buscar presupuestos', { exact: true }).clear();
  await page.getByLabel('Filtrar por estado', { exact: true }).selectOption('Accepted');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByLabel('Filtrar por estado', { exact: true }).selectOption('All statuses');
  await page.getByLabel('Ordenar presupuestos', { exact: true }).selectOption('customer');
  await expect(page.locator('tbody tr').first()).toContainText('Example Customer');
  await page.getByRole('button', { name: `Eliminar ${originalNumber}`, exact: true }).click();
  await page.getByRole('button', { name: 'Eliminar presupuesto', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('settings, logo, custom currency, saved snapshots, export and confirmed import', async ({
  page,
}, testInfo) => {
  await page.goto('/#/settings');
  await page.getByLabel('Nombre del negocio', { exact: true }).fill('Example Business');
  await page.getByLabel('Correo del negocio', { exact: true }).fill('hello@example.com');
  await page.getByLabel('Moneda predeterminada', { exact: true }).fill('CREDITS');
  await page.getByLabel('Impuesto predeterminado (%)', { exact: true }).fill('10');
  await page
    .getByLabel('Cargar logo del negocio', { exact: true })
    .setInputFiles({
      name: 'logo.png',
      mimeType: 'image/png',
      buffer: await page.locator('.brand-mark').screenshot(),
    });
  await expect(page.getByAltText('Vista previa del logo')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar configuración', exact: true }).click();
  await page.reload();
  await expect(page.getByLabel('Nombre del negocio', { exact: true })).toHaveValue('Example Business');
  await createQuote(page);
  await expect(page.getByTestId('grand-total')).toHaveText('CREDITS 110.00');
  await expect(page.getByRole('article')).toContainText('Example Business');
  const previewUrl = page.url();
  await page.goto('/#/settings');
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar copia de seguridad', exact: true }).click();
  const backup = await downloadEvent;
  const path = testInfo.outputPath('export.backup.json');
  await backup.saveAs(path);
  expect(JSON.parse(await readFile(path, 'utf8')).quotations).toHaveLength(1);
  await page.getByLabel('Nombre del negocio', { exact: true }).fill('Example Business Two');
  await page.getByRole('button', { name: 'Guardar configuración', exact: true }).click();
  await page.goto(previewUrl);
  await expect(page.getByRole('article')).toContainText('Example Business');
  await expect(page.getByRole('article')).not.toContainText('Example Business Two');
  await page.goto('/#/settings');
  await page.getByLabel('Importar archivo de respaldo', { exact: true }).setInputFiles(path);
  await expect(page.getByRole('dialog')).toContainText('1 presupuesto');
  await expect(page.getByRole('button', { name: 'Reemplazar e importar', exact: true })).toBeDisabled();
  await page.getByRole('checkbox', { name: /Entiendo que la restauración/ }).check();
  await page.getByRole('button', { name: 'Reemplazar e importar', exact: true }).click();
  await expect(page.getByLabel('Nombre del negocio', { exact: true })).toHaveValue('Example Business');
  await page.reload();
  await expect(page.getByLabel('Moneda predeterminada', { exact: true })).toHaveValue('CREDITS');
  await page
    .getByLabel('Importar archivo de respaldo', { exact: true })
    .setInputFiles({
      name: 'invalid.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"version":999}'),
    });
  await expect(page.getByRole('alert')).toContainText('Respaldo inválido');
  await expect(page.getByLabel('Nombre del negocio', { exact: true })).toHaveValue('Example Business');
});

test('Classic / Modern, print button, A4 print styles and actual PDF output', async ({
  page,
}, testInfo) => {
  await createQuote(page);
  await page.getByRole('button', { name: 'Clásica', exact: true }).click();
  await expect(page.locator('.quote-document')).toHaveClass(/template-classic/);
  await page.screenshot({ path: testInfo.outputPath('classic.png'), fullPage: true });
  await page.getByRole('button', { name: 'Moderna', exact: true }).click();
  await expect(page.locator('.quote-document')).toHaveClass(/template-modern/);
  await page.evaluate(() => {
    window.print = () => {
      document.body.dataset.printed = 'yes';
    };
  });
  await page.getByRole('button', { name: 'Imprimir o guardar PDF', exact: true }).click();
  await expect(page.locator('body')).toHaveAttribute('data-printed', 'yes');
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('navigation')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Imprimir o guardar PDF', exact: true })).toBeHidden();
  await expect(page.getByRole('article')).toBeVisible();
  const pdf = await page.pdf({
    path: testInfo.outputPath('quotation.pdf'),
    format: 'A4',
    preferCSSPageSize: true,
    printBackground: true,
  });
  expect(pdf.byteLength).toBeGreaterThan(5000);
  await page.screenshot({ path: testInfo.outputPath('print.png'), fullPage: true });
});

test('mobile creation stays within viewport and navigation remains usable', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.screenshot({ path: testInfo.outputPath('mobile-dashboard.png'), fullPage: true });
  await page.getByRole('link', { name: 'Crear presupuesto' }).first().click();
  await page.getByLabel('Nombre del cliente *', { exact: true }).fill('Example Customer');
  await page.getByLabel('Ítem 1 nombre', { exact: true }).fill('Example Item');
  await page.getByLabel('Ítem 1 precio unitario', { exact: true }).fill('20');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('mobile-editor.png'), fullPage: true });
  await page.getByRole('button', { name: 'Guardar y previsualizar', exact: true }).first().click();
  await expect(page.getByRole('article')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('unsaved edits prompt before navigation and item deletion works', async ({ page }) => {
  await createQuote(page);
  await page.getByRole('link', { name: 'Editar presupuesto', exact: true }).click();
  await page.getByRole('button', { name: 'Agregar ítem', exact: true }).click();
  await expect(page.getByTestId('item-row')).toHaveCount(2);
  await page.getByRole('button', { name: 'Eliminar ítem 2', exact: true }).click();
  await expect(page.getByTestId('item-row')).toHaveCount(1);
  await page.getByLabel('Nombre del cliente *', { exact: true }).fill('Unsaved Example');
  const dismissed = page.waitForEvent('dialog').then(async (dialog) => {
    expect(dialog.type()).toBe('confirm');
    await dialog.dismiss();
  });
  await Promise.all([dismissed, page.getByRole('link', { name: 'Cancelar', exact: true }).click()]);
  await expect(page.getByLabel('Nombre del cliente *', { exact: true })).toHaveValue('Unsaved Example');
  const accepted = page.waitForEvent('dialog').then(async (dialog) => {
    expect(dialog.type()).toBe('confirm');
    await dialog.accept();
  });
  await Promise.all([accepted, page.getByRole('link', { name: 'Cancelar', exact: true }).click()]);
  await expect(page.getByRole('heading', { name: 'Presupuestos', exact: true })).toBeVisible();
});

test('production app can reload and create a quotation offline after first load', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    if (!registration.active) throw new Error('Offline worker is not active');
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Inicio', exact: true })).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Inicio', exact: true })).toBeVisible();
  await createQuote(page, 'Example Offline Customer');
  await page.reload();
  await expect(page.getByRole('article')).toContainText('Example Offline Customer');
});

test('requested advance recalculates, persists and appears in both printable templates', async ({ page }) => {
  await page.goto('/#/quotations/new');
  await page.getByLabel('Nombre del cliente *', { exact: true }).fill('Cliente de prueba');
  await page.getByLabel('Ítem 1 nombre', { exact: true }).fill('Servicio');
  await page.getByLabel('Ítem 1 precio unitario', { exact: true }).fill('150000');
  await page.getByLabel('Seña solicitada (%)', { exact: true }).fill('30');
  await expect(page.getByTestId('advance-amount')).toContainText('45.000,00');
  await expect(page.getByTestId('advance-balance')).toContainText('105.000,00');
  await page.getByLabel('Ítem 1 cantidad', { exact: true }).fill('2');
  await expect(page.getByTestId('advance-amount')).toContainText('90.000,00');
  await page.getByRole('button', { name: 'Guardar y previsualizar', exact: true }).first().click();
  await page.reload();
  for (const name of ['Clásica', 'Moderna']) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByTestId('advance-balance')).toContainText('210.000,00');
    await expect(page.getByRole('article')).toContainText('Seña solicitada');
  }
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByTestId('advance-amount')).toBeVisible();
  await page.emulateMedia({ media: 'screen' });
  await page.getByRole('link', { name: 'Editar presupuesto', exact: true }).click();
  await expect(page.getByLabel('Seña solicitada (%)', { exact: true })).toHaveValue('30');
  await page.getByLabel('Seña solicitada (%)', { exact: true }).fill('0');
  await expect(page.getByTestId('advance-amount')).toHaveCount(0);
});

test('manual payments persist, stay out of print, lock currency and are not duplicated', async ({ page }) => {
  await createQuote(page);
  await page.getByLabel('Importe recibido', { exact: true }).fill('30');
  await page.getByLabel('Nota del cobro (opcional)', { exact: true }).fill('Seña de prueba');
  await page.getByRole('button', { name: 'Registrar pago', exact: true }).click();
  await expect(page.getByTestId('received-total')).toContainText('30,00');
  await expect(page.getByTestId('received-pending')).toContainText('70,00');
  await page.reload();
  await expect(page.getByTestId('received-total')).toContainText('30,00');
  await page.getByLabel('Importe recibido', { exact: true }).fill('80');
  await page.getByRole('button', { name: 'Registrar pago', exact: true }).click();
  await expect(page.getByTestId('received-excess')).toContainText('10,00');
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('region', { name: 'Seguimiento de cobros' })).toBeHidden();
  await expect(page.getByRole('article')).not.toContainText('Seña de prueba');
  await page.emulateMedia({ media: 'screen' });
  await page.getByRole('button', { name: 'Eliminar registro', exact: true }).last().click();
  await page.getByRole('button', { name: 'Confirmar eliminación', exact: true }).click();
  await expect(page.getByTestId('received-pending')).toContainText('70,00');
  await page.getByRole('link', { name: 'Editar presupuesto', exact: true }).click();
  await expect(page.getByLabel('Moneda *', { exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Guardar y previsualizar', exact: true }).first().click();
  await page.getByRole('button', { name: 'Duplicar', exact: true }).click();
  await expect(page.getByLabel('Moneda *', { exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Guardar y previsualizar', exact: true }).first().click();
  await expect(page.getByTestId('received-total')).toContainText('0,00');
  await expect(page.getByText('Todavía no registraste cobros.')).toBeVisible();
});

test('WhatsApp sharing previews editable text without sending or changing status', async ({ page }) => {
  await createQuote(page);
  await page.getByLabel('Importe recibido', { exact: true }).fill('30');
  await page.getByLabel('Nota del cobro (opcional)', { exact: true }).fill('PRIVATE_PAYMENT');
  await page.getByRole('button', { name: 'Registrar pago', exact: true }).click();
  await page.getByRole('button', { name: 'Compartir por WhatsApp', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Compartir presupuesto' });
  const field = dialog.getByLabel('Mensaje para el cliente', { exact: true });
  await expect(field).toHaveValue(/100,00/);
  await expect(field).not.toHaveValue(/PRIVATE_PAYMENT/);
  await field.fill('Mensaje de prueba & seña');
  const link = dialog.getByRole('link', { name: 'Abrir WhatsApp', exact: true });
  const href = await link.getAttribute('href');
  expect(new URL(href!).searchParams.get('text')).toBe('Mensaje de prueba & seña');
  await dialog.getByRole('button', { name: 'Cerrar ventana', exact: true }).click();
  await expect(page.getByLabel('Estado del presupuesto', { exact: true })).toHaveValue('Draft');
});

test('long quotation prints across multiple A4 pages with private payments hidden', async ({ page }) => {
  await createQuote(page);
  await page.getByRole('link', { name: 'Editar presupuesto', exact: true }).click();
  await page.getByLabel('Ítem 1 nombre', { exact: true }).fill('FIRST_ITEM');
  await page.getByLabel('Ítem 1 descripción', { exact: true }).fill('Detalle extenso. '.repeat(480));
  for (let i = 2; i <= 18; i++) {
    await page.getByRole('button', { name: 'Agregar ítem', exact: true }).click();
    await page.getByLabel(`Ítem ${i} nombre`, { exact: true }).fill(i === 18 ? 'LAST_ITEM' : `Servicio ${i}`);
    await page.getByLabel(`Ítem ${i} descripción`, { exact: true }).fill('Detalle del servicio. '.repeat(18));
  }
  await page.getByRole('button', { name: 'Guardar y previsualizar', exact: true }).first().click();
  await page.getByLabel('Importe recibido', { exact: true }).fill('10');
  await page.getByLabel('Nota del cobro (opcional)', { exact: true }).fill('PRIVATE_PRINT_RECORD');
  await page.getByRole('button', { name: 'Registrar pago', exact: true }).click();
  for (const name of ['Clásica', 'Moderna']) {
    await page.getByRole('button', { name, exact: true }).click();
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByRole('article')).toContainText('FIRST_ITEM');
    await expect(page.getByRole('article')).toContainText('LAST_ITEM');
    await expect(page.getByRole('region', { name: 'Seguimiento de cobros' })).toBeHidden();
    const pdf = await page.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true });
    const pageObjects = pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? [];
    expect(pageObjects.length).toBeGreaterThan(1);
    await page.emulateMedia({ media: 'screen' });
  }
});

test('direct PDF downloads with logo and excludes internal payments', async ({ page }, testInfo) => {
  await page.goto('/#/settings');
  await page.getByLabel('Nombre del negocio', { exact: true }).fill('Diseño Ñandú');
  await page.getByLabel('Cargar logo del negocio', { exact: true }).setInputFiles({
    name: 'logo.png', mimeType: 'image/png', buffer: await page.locator('.brand-mark').screenshot()
  });
  await page.getByRole('button', { name: 'Guardar configuración', exact: true }).click();
  await createQuote(page);
  await page.getByRole('link', { name: 'Editar presupuesto', exact: true }).click();
  await page.getByLabel('Seña solicitada (%)', { exact: true }).fill('30');
  await page.getByRole('button', { name: 'Guardar y previsualizar', exact: true }).first().click();
  await page.getByLabel('Importe recibido', { exact: true }).fill('20');
  await page.getByLabel('Nota del cobro (opcional)', { exact: true }).fill('PRIVATE_PDF_RECORD');
  await page.getByRole('button', { name: 'Registrar pago', exact: true }).click();
  for (const name of ['Clásica', 'Moderna']) {
    await page.getByRole('button', { name, exact: true }).click();
    const event = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Descargar PDF', exact: true }).click();
    const file = await event;
    expect(file.suggestedFilename()).toMatch(/^Presupuesto-[A-Za-z0-9_-]+\.pdf$/);
    const target = testInfo.outputPath(name === 'Clásica' ? 'direct-classic.pdf' : 'direct-modern.pdf');
    await file.saveAs(target);
    const bytes = await readFile(target);
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(bytes.length).toBeGreaterThan(5000);
  }
});
test('prepared file share falls back when unsupported', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false });
  });
  await createQuote(page);
  await page.getByRole('button', { name: 'Preparar para compartir', exact: true }).click();
  await expect(page.getByText('Tu navegador no permite compartir archivos directamente.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Compartir archivo', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Descargar PDF', exact: true })).toBeEnabled();
});

test('imports between isolated browser contexts without losing local quotes or settings', async ({ page, browser }, testInfo) => {
  await createQuote(page, 'Local customer');
  await page.goto('/#/settings');
  await page.getByLabel('Nombre del negocio', { exact: true }).fill('Local business');
  await page.getByRole('button', { name: 'Guardar configuración', exact: true }).click();
  const remote = await browser.newContext({ baseURL: new URL(page.url()).origin });
  try {
    const other = await remote.newPage();
    await createQuote(other, 'Remote customer');
    await other.getByLabel('Importe recibido', { exact: true }).fill('20');
    await other.getByLabel('Nota del cobro (opcional)', { exact: true }).fill('Remote payment');
    await other.getByRole('button', { name: 'Registrar pago', exact: true }).click();
    await other.goto('/#/settings');
    const event = other.waitForEvent('download');
    await other.getByRole('button', { name: 'Descargar copia de seguridad', exact: true }).click();
    const backup = await event;
    const path = testInfo.outputPath('remote.backup.json');
    await backup.saveAs(path);
    const select = page.getByLabel('Seleccionar copia para importar presupuestos', { exact: true });
    await select.setInputFiles(path);
    await expect(page.getByRole('dialog')).toContainText('Nuevos: 1');
    await expect(page.getByRole('dialog')).toContainText('Total final: 2');
    await expect(page.getByRole('button', { name: 'Confirmar importación', exact: true })).toBeDisabled();
    await page.getByRole('checkbox', { name: /Confirmo los reemplazos/ }).check();
    await page.getByRole('button', { name: 'Confirmar importación', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.reload();
    await expect(page.getByLabel('Nombre del negocio', { exact: true })).toHaveValue('Local business');
    const data = await page.evaluate(() => JSON.parse(localStorage.getItem('quotation-manager:v1')!));
    expect(data.quotations).toHaveLength(2);
    expect(data.quotations.find((q: any) => q.customer.name === 'Remote customer').receivedPayments[0].note).toBe('Remote payment');
    expect(data.quotations.find((q: any) => q.customer.name === 'Local customer')).toBeTruthy();
    expect(new Set(data.quotations.map((q: any) => q.number)).size).toBe(2);
    await select.setInputFiles(path);
    await expect(page.getByRole('dialog')).toContainText('Nuevos: 0');
    await expect(page.getByRole('dialog')).toContainText('Total final: 2');
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('quotation-manager:v1')!).quotations.length)).toBe(2);
  } finally { await remote.close(); }
});

test('stale browser tab cannot overwrite newer business settings', async ({ page, context }) => {
  await page.goto('/#/settings');
  const second = await context.newPage();
  await second.goto(page.url());
  try {
    await expect(second.getByLabel('Nombre del negocio', { exact: true })).toHaveValue('');
    await page.getByLabel('Nombre del negocio', { exact: true }).fill('Current business');
    await page.getByRole('button', { name: 'Guardar configuración', exact: true }).click();
    await expect(second.getByText('Los datos cambiaron en otra pestaña.', { exact: false })).toBeVisible();
    await second.getByLabel('Nombre del negocio', { exact: true }).fill('Stale business');
    await second.getByRole('button', { name: 'Guardar configuración', exact: true }).click();
    await expect(second.getByText('Recargá antes de guardar para evitar sobrescribirlos.', { exact: false })).toBeVisible();
    await second.reload();
    await expect(second.getByLabel('Nombre del negocio', { exact: true })).toHaveValue('Current business');
  } finally { await second.close(); }
});
test('corrupt local data can be exported unchanged before explicit recovery', async ({ page }, testInfo) => {
  await page.goto('/#/settings');
  await page.evaluate(() => localStorage.setItem('quotation-manager:v1', 'broken original data'));
  await page.reload();
  const event = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar datos originales', exact: true }).click();
  const file = await event;
  const path = testInfo.outputPath('corrupt-original.json');
  await file.saveAs(path);
  expect(await readFile(path, 'utf8')).toBe('broken original data');
  expect(await page.evaluate(() => localStorage.getItem('quotation-manager:v1'))).toBe('broken original data');
});
