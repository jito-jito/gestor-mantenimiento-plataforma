import { expect, test } from '@playwright/test';
import { api, newAsset, ok, RUN, signIn, USERS } from './support';

test.describe('RF-01 Activos', () => {
  test('CP-18 Registro de un activo', async ({ page }) => {
    await signIn(page, USERS.admin);
    await page.goto('/activos');
    await page.getByRole('button', { name: 'Nuevo activo' }).click();
    const form = page.getByRole('form', { name: 'Nuevo activo' });
    await form.getByLabel('Código').fill(`CP18-${RUN}`);
    await form.getByLabel('Nombre').fill('Torno CNC');
    await form.getByLabel('Modelo').fill('Haas ST-10');
    await form.getByLabel('Estado').selectOption('OPERATIONAL');
    await form.getByRole('button', { name: 'Guardar activo' }).click();
    const row = page.getByRole('row', { name: new RegExp(`CP18-${RUN}`) });
    await expect(row).toContainText('Torno CNC');
    await expect(row).toContainText('Haas ST-10');
    await expect(row).toContainText('Operativo');
  });

  test('CP-19 Código de activo duplicado', async ({ page }) => {
    const asset = await newAsset('CP19');
    await signIn(page, USERS.admin);
    await page.goto('/activos');
    await page.getByRole('button', { name: 'Nuevo activo' }).click();
    const form = page.getByRole('form', { name: 'Nuevo activo' });
    await form.getByLabel('Código').fill(asset.assetCode);
    await form.getByLabel('Nombre').fill('Duplicado');
    await form.getByLabel('Modelo').fill('X');
    await form.getByRole('button', { name: 'Guardar activo' }).click();
    await expect(form.getByRole('alert')).toContainText('El código de activo ya existe');
    const admin = await api(USERS.admin);
    const list = await ok<{ total: number }>(await admin.get(`assets?q=${asset.assetCode}`));
    expect(list.total).toBe(1);
  });

  test('CP-20 Cambio de estado e historial con usuario, fecha y valores', async ({ page }) => {
    const asset = await newAsset('CP20');
    await signIn(page, USERS.admin);
    await page.goto(`/activos/${asset.id}`);
    await page.getByLabel('Estado').selectOption('UNDER_MAINTENANCE');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByRole('status')).toContainText('Cambios guardados');
    await page.getByRole('tab', { name: 'Historial' }).click();
    const timeline = page.locator('ol.timeline');
    await expect(timeline.getByRole('listitem')).toHaveCount(2);
    // Valores anterior y nuevo, y el nombre de quien hizo el cambio.
    await expect(timeline).toContainText('Ana Rojas');
    await expect(timeline).toContainText('Operativo');
    await expect(timeline).toContainText('En mantención');
  });

  test('CP-21 Campos obligatorios del formulario de activo', async ({ page }) => {
    await signIn(page, USERS.admin);
    await page.goto('/activos');
    await page.getByRole('button', { name: 'Nuevo activo' }).click();
    let posted = false;
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().includes('/api/v1/assets')) posted = true;
    });
    const form = page.getByRole('form', { name: 'Nuevo activo' });
    await form.getByRole('button', { name: 'Guardar activo' }).click();
    await expect(form.locator('.field-error')).toHaveCount(3);
    expect(posted).toBe(false);
  });

  test('CP-22 Búsqueda y filtro del listado de activos', async ({ page }) => {
    const a = await newAsset('CP22A', 'Bomba centrífuga');
    const b = await newAsset('CP22B', 'Caldera');
    const admin = await api(USERS.admin);
    await ok(await admin.put(`assets/${b.id}`, {
      data: { name: 'Caldera', model: 'Modelo E2E', status: 'OUT_OF_SERVICE', version: b.version },
    }));
    await signIn(page, USERS.admin);
    await page.goto('/activos');
    // 1. Código parcial: «CP22A-» deja fuera a CP22B.
    await page.getByLabel('Buscar activos').fill('CP22A-');
    await page.getByRole('button', { name: 'Buscar' }).click();
    await expect(page.getByRole('row', { name: new RegExp(a.assetCode) })).toBeVisible();
    await expect(page.getByRole('row', { name: /CP22B/ })).toHaveCount(0);
    // 2. Filtro por estado: con «CP22» solo queda el que está fuera de servicio.
    await page.getByLabel('Buscar activos').fill('CP22');
    await page.getByLabel('Estado', { exact: true }).selectOption('OUT_OF_SERVICE');
    await page.getByRole('button', { name: 'Buscar' }).click();
    await expect(page.getByRole('row', { name: new RegExp(b.assetCode) })).toBeVisible();
    await expect(page.getByRole('row', { name: new RegExp(a.assetCode) })).toHaveCount(0);
  });

  test('CP-23 Baja lógica de un activo', async ({ page }) => {
    const asset = await newAsset('CP23');
    await signIn(page, USERS.admin);
    await page.goto('/activos');
    await page.getByLabel('Buscar activos').fill(asset.assetCode);
    await page.getByRole('button', { name: 'Buscar' }).click();
    await page.getByRole('row', { name: new RegExp(asset.assetCode) }).getByRole('button', { name: 'Dar de baja' }).click();
    await page.getByLabel('Motivo').fill('Equipo reemplazado (prueba E2E)');
    await page.getByRole('button', { name: 'Confirmar baja' }).click();
    await expect(page.getByRole('row', { name: new RegExp(asset.assetCode) })).toHaveCount(0);
    const admin = await api(USERS.admin);
    const history = await ok<{ operation: string }[]>(await admin.get(`assets/${asset.id}/history`));
    expect(history.map((h) => h.operation)).toContain('DEACTIVATE');
  });

  test('CP-24 El auditor consulta el historial de un activo sin poder editarlo', async ({ page }) => {
    const asset = await newAsset('CP24');
    const admin = await api(USERS.admin);
    await ok(await admin.put(`assets/${asset.id}`, {
      data: { name: 'Activo editado', model: 'Modelo E2E', status: 'OUT_OF_SERVICE', version: asset.version },
    }));
    await signIn(page, USERS.auditor);
    await page.goto(`/activos/${asset.id}`);
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0);
    await page.getByRole('tab', { name: 'Historial' }).click();
    const timeline = page.locator('ol.timeline');
    await expect(timeline.getByRole('listitem')).toHaveCount(2);
    await expect(timeline).toContainText('Ana Rojas');
    await expect(timeline).toContainText('Fuera de servicio');
  });
});
