import { expect, request, test } from '@playwright/test';
import { api, advance, newAsset, newTicket, ok, signIn, USERS, userId, nav, type Ticket } from './support';

test.describe('RNF-02 Seguridad y permisos', () => {
  test('CP-03 Ruta protegida sin sesión redirige al inicio de sesión', async ({ page }) => {
    await page.goto('/activos');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('CP-04 El menú del técnico no muestra opciones de administración', async ({ page }) => {
    await signIn(page, USERS.tech);
    await expect(page).toHaveURL(/\/mis-tareas$/);
    await expect(nav(page, 'Incidencias')).toBeVisible();
    for (const hidden of ['Usuarios', 'Avisos por correo', 'Auditoría', 'Reportes e indicadores', 'Panel de control']) {
      await expect(nav(page, hidden)).toHaveCount(0);
    }
    await page.goto('/usuarios');
    await expect(page).toHaveURL(/\/acceso-denegado$/);
  });

  test('CP-05 El auditor consulta reportes y auditoría pero no puede modificar', async ({ page }) => {
    await signIn(page, USERS.auditor);
    await expect(page).toHaveURL(/\/reportes$/);
    await expect(nav(page, 'Auditoría')).toBeVisible();
    await nav(page, 'Activos').click();
    await expect(page.getByRole('heading', { name: 'Activos' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nuevo activo' })).toHaveCount(0);
    const auditor = await api(USERS.auditor);
    const res = await auditor.post('assets', { data: { assetCode: 'AUD-X', name: 'x', model: 'x' } });
    expect(res.status()).toBe(403);
  });

  test('CP-06 La API rechaza una llamada sin identidad con 401 y problem+json', async () => {
    const anonymous = await api();
    const res = await anonymous.get('assets');
    expect(res.status()).toBe(401);
    expect(res.headers()['content-type']).toContain('application/problem+json');
  });

  test('CP-07 Un técnico no ve tickets ajenos pero sí los que reportó', async () => {
    const asset = await newAsset('CP07');
    const tech3 = USERS.tech3;
    await userId(tech3);
    // T-A: lo reporta el técnico 2 y se asigna al técnico 3.
    const ta: Ticket = await advance(await newTicket(USERS.tech2, asset.id), 'ASSIGNED', tech3);
    // T-B: lo reporta el técnico 1 y se asigna al técnico 3.
    const tb: Ticket = await advance(await newTicket(USERS.tech, asset.id), 'ASSIGNED', tech3);
    const tech1 = await api(USERS.tech);
    const other = await tech1.get(`tickets/${ta.id}`);
    expect(other.status()).toBe(404);
    expect(await other.text()).not.toContain('Creada por la suite E2E');
    expect((await tech1.get(`tickets/${tb.id}`)).status()).toBe(200);
  });

  test('CP-08 Un técnico no puede crear usuarios (403)', async () => {
    const tech = await api(USERS.tech);
    const res = await tech.post('users', {
      data: { email: `cp08-${Date.now()}@demo.local`, displayName: 'No permitido', role: 'TECHNICIAN' },
    });
    expect(res.status()).toBe(403);
  });

  test('CP-09 Las rutas internas no se publican y exigen clave de servicio', async () => {
    const anonymous = await api(USERS.admin);
    // Por el dominio público (Nginx): /api/internal no existe.
    const base = process.env.E2E_BASE_URL ?? 'http://localhost:8080';
    const viaPublic = await (await request.newContext()).get(`${base}/api/internal/v1/assets/00000000-0000-0000-0000-000000000000`);
    expect(viaPublic.status()).toBe(404);
    expect((await anonymous.get('../internal/v1/assets/00000000-0000-0000-0000-000000000000')).status()).toBe(404);
    // Directo al servicio, sin X-Internal-Key: 401.
    const direct = await (await request.newContext()).get(
      `${process.env.E2E_ASSET_URL ?? 'http://localhost:3001'}/internal/v1/assets/00000000-0000-0000-0000-000000000000`,
      { headers: { 'X-Demo-Role': 'ADMIN', 'X-Demo-User': 'demo-admin' } },
    );
    expect([401, 403]).toContain(direct.status());
    await ok(await anonymous.get('assets'));
  });
});
