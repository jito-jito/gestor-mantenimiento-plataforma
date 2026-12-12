import { expect, test } from '@playwright/test';
import { api, newAsset, newTicket, ok, RUN, signIn, USERS, userId } from './support';

interface Notice {
  id: string;
  subject: string;
  recipient: string;
  status: string;
}

test.describe('RF-05 Avisos', () => {
  test('CP-43 Aviso por correo ante una emergencia', async () => {
    const asset = await newAsset('CP43');
    const t = await newTicket(USERS.tech, asset.id, 'EMERGENCY', `Explosión de válvula ${RUN}`);
    const admin = await api(USERS.admin);
    await expect
      .poll(
        async () => {
          const page = await ok<{ items: Notice[] }>(await admin.get(`notifications?q=${encodeURIComponent(t.code)}`));
          return page.items.find((n) => n.recipient === USERS.admin.email)?.status;
        },
        { timeout: 30_000 },
      )
      .toBe('sent');
  });

  test('CP-45 Consulta y filtro de avisos por estado', async ({ page }) => {
    await signIn(page, USERS.admin);
    await page.goto('/avisos');
    await page.getByLabel('Estado').selectOption('sent');
    await expect(page.getByRole('row').nth(1)).toBeVisible();
    const statuses = await page.locator('tbody .chip[data-notice]').allInnerTexts();
    expect(statuses.length).toBeGreaterThan(0);
    expect(new Set(statuses)).toEqual(new Set(['Enviado']));
    await page.getByRole('button', { name: 'Detalle' }).first().click();
    await expect(page.getByText('Intentos de entrega')).toBeVisible();
  });
});

test.describe('RF-06 Usuarios', () => {
  test('CP-46 Alta de usuario con rol técnico', async ({ page }) => {
    const email = `cp46-${RUN.toLowerCase()}@demo.local`;
    await signIn(page, USERS.admin);
    await page.goto('/usuarios');
    await page.getByRole('button', { name: 'Nuevo usuario' }).click();
    await page.getByLabel('Correo').fill(email);
    await page.getByLabel('Nombre', { exact: true }).fill('Pedro Soto');
    await page.getByRole('form', { name: 'Usuario' }).getByLabel('Rol').selectOption('TECHNICIAN');
    await page.getByRole('button', { name: 'Crear usuario' }).click();
    const row = page.getByRole('row', { name: new RegExp(email) });
    await expect(row).toContainText('Pedro Soto');
    await expect(row).toContainText('Técnico');
  });

  test('CP-47 Alta de usuario con correo ya registrado', async ({ page }) => {
    await signIn(page, USERS.admin);
    await page.goto('/usuarios');
    await page.getByRole('button', { name: 'Nuevo usuario' }).click();
    await page.getByLabel('Correo').fill(USERS.tech.email);
    await page.getByLabel('Nombre', { exact: true }).fill('Duplicado');
    await page.getByRole('button', { name: 'Crear usuario' }).click();
    await expect(page.getByRole('alert')).toContainText('Ya existe un usuario con ese correo');
    const admin = await api(USERS.admin);
    const list = await ok<{ total: number }>(await admin.get(`users?q=${encodeURIComponent(USERS.tech.email)}`));
    expect(list.total).toBe(1);
  });

  test('CP-48 Baja lógica de un usuario con tickets históricos', async () => {
    const leaving = {
      id: `e2e-leaving-${RUN}`,
      role: 'TECHNICIAN',
      name: 'Técnico Saliente',
      email: `saliente-${RUN.toLowerCase()}@demo.local`,
      label: '',
    } as const;
    const asset = await newAsset('CP48');
    const t = await newTicket(leaving, asset.id);
    const admin = await api(USERS.admin);
    await ok(await admin.delete(`users/${await userId(leaving)}`, { data: { reason: 'Dejó la empresa (E2E)' } }), 204);
    const ticket = await ok<{ reportedByName: string }>(await admin.get(`tickets/${t.id}`));
    expect(ticket.reportedByName).toBe('Técnico Saliente');
    const asLeaving = await api(leaving);
    expect((await asLeaving.get('tickets')).status()).toBe(403);
  });
});

test.describe('RF-07 Mantenimiento preventivo', () => {
  test('CP-49 Alta de plan preventivo mensual', async ({ page }) => {
    const asset = await newAsset('CP49', 'Caldera mensual');
    await userId(USERS.tech);
    await signIn(page, USERS.admin);
    await page.goto('/preventivos');
    await page.getByRole('tab', { name: 'Planes' }).click();
    await page.getByRole('button', { name: 'Nuevo plan' }).click();
    const form = page.getByRole('form', { name: 'Plan preventivo' });
    await form.getByLabel('Nombre').fill(`Revisión mensual ${RUN}`);
    await form.getByLabel('Buscar activo').fill(asset.assetCode);
    await form.locator('select option', { hasText: asset.assetCode }).waitFor({ state: 'attached' });
    await form.locator('select[formcontrolname=assetId]').selectOption({ label: `${asset.assetCode} · Caldera mensual` });
    await form.locator('select[formcontrolname=assignedTechnicianId] option', { hasText: 'Luis Pérez' }).waitFor({ state: 'attached' });
    await form.locator('select[formcontrolname=assignedTechnicianId]').selectOption({ label: 'Luis Pérez' });
    await form.getByLabel('Cada (días)').fill('30');
    await form.getByRole('button', { name: 'Guardar plan' }).click();
    await page.getByRole('tab', { name: 'Calendario' }).click();
    await expect(page.getByRole('link', { name: `Revisión mensual ${RUN}` }).first()).toBeVisible();
  });

  test.fixme('CP-50 Una segunda ejecución del mismo período se rechaza', async () => {
    // En la arquitectura v2.5 las ejecuciones las genera el plan (una por fecha, sin registro manual),
    // así que no existe la operación de «registrar otra ejecución». El caso se reescribe en el plan v1.2.
  });

  test('CP-51 El técnico completa una ejecución preventiva con bitácora', async ({ page }) => {
    const asset = await newAsset('CP51');
    const admin = await api(USERS.admin);
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Santiago' });
    await ok(
      await admin.post('preventive-plans', {
        data: { name: `Lubricación ${RUN}`, assetId: asset.id, frequencyDays: 7, startDate: today, assignedTechnicianId: await userId(USERS.tech) },
      }),
      201,
    );
    await signIn(page, USERS.tech);
    await page.getByRole('link', { name: `Lubricación ${RUN}` }).first().click();
    await page.getByLabel('Trabajo realizado').fill('Se lubricaron los rodamientos.');
    await page.getByRole('button', { name: 'Agregar a la bitácora' }).click();
    await expect(page.getByText('Se lubricaron los rodamientos.')).toBeVisible();
    await page.getByRole('button', { name: 'Marcar realizada' }).click();
    await expect(page.locator('.chip[data-exec="DONE"]')).toHaveText('Realizada');
  });
});
