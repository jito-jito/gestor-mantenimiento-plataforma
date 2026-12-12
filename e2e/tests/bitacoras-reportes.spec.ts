import { expect, test } from '@playwright/test';
import { advance, api, newAsset, newTicket, ok, RUN, signIn, USERS } from './support';

test.describe('RF-03 Bitácoras', () => {
  test('CP-35 Bitácora vinculada al ticket y al activo', async ({ page }) => {
    const asset = await newAsset('CP35');
    const t = await advance(await newTicket(USERS.tech, asset.id), 'IN_PROGRESS');
    await signIn(page, USERS.tech);
    await page.goto(`/incidencias/${t.id}`);
    const text = `Se ajustó la correa de transmisión ${RUN}`;
    await page.getByLabel('Trabajo realizado').fill(text);
    await page.getByLabel('Minutos dedicados').fill('30');
    await page.getByRole('button', { name: 'Agregar a la bitácora' }).click();
    await expect(page.getByText(text)).toBeVisible();
    // También debe verse desde la ficha del activo.
    await signIn(page, USERS.admin);
    await page.goto(`/activos/${asset.id}`);
    await page.getByRole('tab', { name: 'Bitácoras' }).click();
    await expect(page.getByText(text)).toBeVisible();
  });

  test('CP-36 Bitácora sin ningún vínculo', async () => {
    const tech = await api(USERS.tech);
    const res = await tech.post('work-logs', { data: { description: 'Sin vínculo' } });
    expect([400, 422]).toContain(res.status());
  });

  test('CP-37 Edición de bitácora con revisión', async ({ page }) => {
    const asset = await newAsset('CP37');
    const t = await advance(await newTicket(USERS.tech, asset.id), 'IN_PROGRESS');
    const tech = await api(USERS.tech);
    await ok(await tech.post('work-logs', { data: { ticketId: t.id, description: 'Texto original', minutesSpent: 10 } }), 201);
    await signIn(page, USERS.tech);
    await page.goto(`/incidencias/${t.id}`);
    await page.getByRole('button', { name: 'Editar' }).click();
    await page.getByLabel('Editar registro').fill('Texto corregido');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText('Texto corregido')).toBeVisible();
    await page.getByRole('button', { name: 'Ver versiones' }).click();
    const versions = page.locator('ol.timeline ul');
    await expect(versions).toContainText('Registro 1');
    await expect(versions).toContainText('Texto original');
    await expect(versions).toContainText('Edición 2');
  });

  test('CP-38 Filtro de bitácoras por activo', async () => {
    const a = await newAsset('CP38A');
    const b = await newAsset('CP38B');
    // Bitácoras directas sobre el activo (las registra el administrador).
    const admin = await api(USERS.admin);
    for (const asset of [a, b]) {
      await ok(await admin.post('work-logs', { data: { assetId: asset.id, description: `Inspección ${asset.assetCode}` } }), 201);
    }
    const page = await ok<{ items: { description: string }[] }>(await admin.get(`work-logs?assetId=${a.id}`));
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items.every((l) => l.description.includes(a.assetCode))).toBe(true);
  });
});

test.describe('RF-04 Reportes', () => {
  test('CP-39 Reporte de fallas por activo con datos conocidos', async ({ page }) => {
    const a = await newAsset('CP39A', 'Activo A');
    const b = await newAsset('CP39B', 'Activo B');
    for (let i = 0; i < 3; i++) await newTicket(USERS.admin, a.id);
    await newTicket(USERS.admin, b.id);
    await signIn(page, USERS.admin);
    await page.goto('/reportes');
    const failures = page.locator('section', { has: page.getByRole('heading', { name: 'Activos con más fallas' }) });
    const rowA = failures.getByRole('listitem').filter({ hasText: a.assetCode });
    const rowB = failures.getByRole('listitem').filter({ hasText: b.assetCode });
    await expect(rowA.locator('strong')).toHaveText('3');
    await expect(rowB.locator('strong')).toHaveText('1');
    const order = await failures.getByRole('listitem').allInnerTexts();
    expect(order.findIndex((t) => t.includes(a.assetCode))).toBeLessThan(order.findIndex((t) => t.includes(b.assetCode)));
  });

  test.fixme('CP-40 Tiempo promedio de respuesta (horas fijas 10:00–10:10 y 11:00–11:30)', async () => {
    // Necesita tickets con horas de creación e inicio controladas; la API usa la hora del servidor.
    // Se verifica con la prueba de servicio de Maintenance (fechas sembradas en la base).
  });

  test.fixme('CP-41 Tiempo promedio de reparación (cierres a las 12:10 y 12:30)', async () => {
    // Igual que CP-40: requiere horas controladas.
  });

  test('CP-42 El auditor filtra los reportes por rango de fechas', async ({ page }) => {
    await signIn(page, USERS.auditor);
    await page.getByLabel('Desde').first().fill('2020-01-01');
    await page.getByLabel('Hasta').first().fill('2020-01-31');
    await page.getByRole('button', { name: 'Calcular' }).click();
    await expect(page.getByText('Período: 01-01-2020 al 31-01-2020')).toBeVisible();
    await expect(page.locator('.stats')).toContainText('0 incidencias creadas');
  });
});
