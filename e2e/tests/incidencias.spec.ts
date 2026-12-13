import { expect, test } from '@playwright/test';
import { advance, api, newAsset, newTicket, ok, RUN, signIn, userId, USERS, type Ticket } from './support';

interface History {
  history: { action: string; toStatus: string | null; actorId: string; changeData: Record<string, unknown> }[];
  approvals: { decision: string }[];
}

test.describe('RF-02 Incidencias', () => {
  test('CP-25 El técnico reporta una incidencia NORMAL', async ({ page }) => {
    const asset = await newAsset('CP25', 'Prensa hidráulica');
    await signIn(page, USERS.tech);
    await page.goto('/incidencias/nueva');
    await page.getByLabel('Buscar activo').fill(asset.assetCode);
    await page.locator('select option', { hasText: asset.assetCode }).waitFor({ state: 'attached' });
    await page.locator('select[formcontrolname=assetId]').selectOption({ label: `${asset.assetCode} · Prensa hidráulica` });
    await page.getByLabel('Prioridad').selectOption('NORMAL');
    await page.getByLabel('Título').fill(`Ruido anormal ${RUN}`);
    await page.getByLabel('Descripción').fill('Golpeteo al iniciar el ciclo.');
    await page.getByRole('button', { name: 'Reportar' }).click();
    await expect(page).toHaveURL(/\/incidencias\/[0-9a-f-]{36}$/);
    await expect(page.locator('.chip[data-ticket="OPEN"]')).toHaveText('Abierta');
    await expect(page.locator('.details')).toContainText(`${asset.assetCode} Prensa hidráulica`);
  });

  test('CP-26 Incidencia EMERGENCY destacada y con aviso', async ({ page }) => {
    const asset = await newAsset('CP26');
    const t = await newTicket(USERS.tech, asset.id, 'EMERGENCY', `Incendio en tablero ${RUN}`);
    await signIn(page, USERS.admin);
    await page.goto('/incidencias');
    const row = page.getByRole('row', { name: new RegExp(t.code) });
    await expect(row.locator('.chip[data-priority="EMERGENCY"]')).toHaveText('Emergencia');
    const admin = await api(USERS.admin);
    await expect
      .poll(async () => (await ok<{ total: number }>(await admin.get(`notifications?q=${encodeURIComponent(t.code)}`))).total, {
        timeout: 20_000,
      })
      .toBeGreaterThan(0);
  });

  test('CP-27 El administrador asigna y el técnico la ve en su lista', async ({ page, browser }) => {
    const asset = await newAsset('CP27');
    const t = await newTicket(USERS.admin, asset.id, 'URGENT', `Fuga de vapor ${RUN}`);
    await signIn(page, USERS.admin);
    await page.goto(`/incidencias/${t.id}`);
    await page.getByRole('button', { name: 'Asignar técnico' }).click();
    const panel = page.getByRole('region', { name: 'Asignar técnico' });
    await panel.locator('select option', { hasText: 'Luis Pérez' }).waitFor({ state: 'attached' });
    await panel.getByRole('combobox').selectOption({ label: 'Luis Pérez (luis.perez@demo.local)' });
    await panel.getByRole('button', { name: 'Asignar', exact: true }).click();
    await expect(page.locator('.chip[data-ticket="ASSIGNED"]')).toBeVisible();
    const techPage = await (await browser.newContext()).newPage();
    await signIn(techPage, USERS.tech);
    await expect(techPage.getByRole('link', { name: t.code })).toBeVisible();
  });

  test('CP-28 Ciclo completo: ejecución, solicitud de cierre y aprobación', async ({ page }) => {
    const asset = await newAsset('CP28');
    const t = await advance(await newTicket(USERS.tech, asset.id), 'PENDING_APPROVAL');
    await signIn(page, USERS.admin);
    await page.goto(`/incidencias/${t.id}`);
    await page.getByRole('button', { name: 'Aprobar cierre' }).click();
    await expect(page.locator('.chip[data-ticket="CLOSED"]')).toHaveText('Cerrada');
    await expect(page.getByText('Decisiones de cierre')).toBeVisible();
    const admin = await api(USERS.admin);
    const h = await ok<History>(await admin.get(`tickets/${t.id}/history`));
    expect(h.history.map((e) => e.toStatus)).toEqual(
      expect.arrayContaining(['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'PENDING_APPROVAL', 'CLOSED']),
    );
    expect(h.approvals.map((a) => a.decision)).toEqual(['APPROVED']);
  });

  test('CP-29 Transición inválida: cerrar una incidencia abierta', async ({ page }) => {
    const asset = await newAsset('CP29');
    const t = await newTicket(USERS.admin, asset.id);
    await signIn(page, USERS.admin);
    await page.goto(`/incidencias/${t.id}`);
    await expect(page.getByRole('button', { name: 'Asignar técnico' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Aprobar cierre' })).toHaveCount(0);
    const admin = await api(USERS.admin);
    const res = await admin.post(`tickets/${t.id}/approve`, { data: { decision: 'APPROVE', version: t.version } });
    expect([409, 422]).toContain(res.status());
    expect((await ok<Ticket>(await admin.get(`tickets/${t.id}`))).status).toBe('OPEN');
  });

  test('CP-30 Cancelación auditada con motivo', async ({ page }) => {
    const asset = await newAsset('CP30');
    const t = await newTicket(USERS.admin, asset.id);
    await signIn(page, USERS.admin);
    await page.goto(`/incidencias/${t.id}`);
    await page.getByRole('button', { name: 'Cancelar incidencia' }).click();
    await page.getByLabel('Motivo (al menos 5 caracteres)').fill('Reportada por error (E2E)');
    await page.getByRole('button', { name: 'Confirmar cancelación' }).click();
    await expect(page.locator('.chip[data-ticket="CANCELLED"]')).toHaveText('Cancelada');
    await expect(page.locator('.details')).toContainText('Reportada por error (E2E)');
    const admin = await api(USERS.admin);
    const cancel = (await ok<History>(await admin.get(`tickets/${t.id}/history`))).history.find((e) => e.action === 'CANCEL');
    expect(cancel?.changeData).toMatchObject({ reason: 'Reportada por error (E2E)' });
    expect(cancel?.actorId).toBeTruthy();
  });

  test('CP-31 Incidencia sobre un activo inexistente o dado de baja', async () => {
    const admin = await api(USERS.admin);
    const missing = await admin.post('tickets', {
      data: { title: 'Activo fantasma', description: 'No existe', priority: 'NORMAL', assetId: '00000000-0000-4000-8000-000000000000' },
    });
    expect(missing.status()).toBe(422);
    const asset = await newAsset('CP31');
    await ok(await admin.delete(`assets/${asset.id}`, { data: { reason: 'Baja para CP-31' } }), 204);
    const inactive = await admin.post('tickets', {
      data: { title: 'Activo de baja', description: 'Dado de baja', priority: 'NORMAL', assetId: asset.id },
    });
    expect(inactive.status()).toBe(422);
    const list = await ok<{ total: number }>(await admin.get('tickets?q=Activo%20fantasma'));
    expect(list.total).toBe(0);
  });

  test('CP-32 Edición concurrente del mismo ticket (bloqueo optimista)', async () => {
    const asset = await newAsset('CP32');
    const t = await newTicket(USERS.admin, asset.id);
    const admin = await api(USERS.admin);
    const body = { title: 'Primera edición', description: 'Descripción editada', priority: 'NORMAL', version: t.version };
    await ok(await admin.put(`tickets/${t.id}`, { data: body }));
    const second = await admin.put(`tickets/${t.id}`, { data: { ...body, title: 'Segunda edición' } });
    expect(second.status()).toBe(409);
  });

  test('CP-33 Reportar una incidencia desde un celular (390×844)', async ({ browser }) => {
    const asset = await newAsset('CP33', 'Compresor móvil');
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    await signIn(page, USERS.tech);
    await page.goto('/incidencias/nueva');
    await page.getByLabel('Buscar activo').fill(asset.assetCode);
    await page.locator('select option', { hasText: asset.assetCode }).waitFor({ state: 'attached' });
    await page.locator('select[formcontrolname=assetId]').selectOption({ label: `${asset.assetCode} · Compresor móvil` });
    await page.getByLabel('Título').fill(`Desde el celular ${RUN}`);
    await page.getByLabel('Descripción').fill('Vibración en el motor.');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const submit = page.getByRole('button', { name: 'Reportar' });
    const box = await submit.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    await submit.tap();
    await expect(page).toHaveURL(/\/incidencias\/[0-9a-f-]{36}$/);
  });

  test('DEF-11 «Todos los estados» (por defecto) también lista las cerradas', async ({ page }) => {
    const asset = await newAsset('DEF11');
    const ticket = await newTicket(USERS.tech, asset.id, 'NORMAL', `Cerrada ${RUN}`);
    await advance(ticket, 'CLOSED');
    await signIn(page, USERS.admin);
    await page.goto('/incidencias');
    await expect(page.locator('#ticket-status')).toHaveValue('');
    await page.getByPlaceholder('Buscar por título o activo').fill(`Cerrada ${RUN}`);
    await page.getByRole('button', { name: 'Buscar' }).click();
    const row = page.getByRole('row', { name: new RegExp(`Cerrada ${RUN}`) });
    await expect(row).toBeVisible();
    await expect(row.locator('.chip[data-ticket="CLOSED"]')).toHaveText('Cerrada');
  });

  test('H09 El buscador de técnicos filtra en la API, no solo los primeros 100', async ({ page }) => {
    await userId(USERS.tech2);
    await userId(USERS.tech3);
    const asset = await newAsset('H09');
    const t = await newTicket(USERS.admin, asset.id, 'NORMAL', `Buscar técnico ${RUN}`);
    await signIn(page, USERS.admin);
    await page.goto(`/incidencias/${t.id}`);
    await page.getByRole('button', { name: 'Asignar técnico' }).click();
    const panel = page.getByRole('region', { name: 'Asignar técnico' });
    const options = panel.locator('select option:not([disabled])');
    await expect(options.filter({ hasText: 'Técnico Tres' })).toHaveCount(1);
    await panel.getByRole('searchbox', { name: 'Buscar técnico' }).fill('tecnico2@');
    await expect(options).toHaveText(['Técnico Dos (tecnico2@demo.local)']);
    await panel.getByRole('combobox').selectOption({ label: 'Técnico Dos (tecnico2@demo.local)' });
    await panel.getByRole('button', { name: 'Asignar', exact: true }).click();
    await expect(page.locator('.chip[data-ticket="ASSIGNED"]')).toBeVisible();
  });
});
