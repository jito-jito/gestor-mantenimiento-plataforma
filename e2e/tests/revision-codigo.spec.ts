import { expect, test } from '@playwright/test';
import { advance, api, newAsset, newTicket, ok, RUN, signIn, USERS } from './support';

/** Casos agregados por la revisión del código del 13/12 (observaciones H07 y H09). */
test.describe('Revisión del código', () => {
  test('H07 El administrador edita una incidencia y el cambio queda en el historial', async ({ page }) => {
    const asset = await newAsset('H07A');
    const t = await newTicket(USERS.admin, asset.id, 'NORMAL', `Ruido en rodamiento ${RUN}`);
    await signIn(page, USERS.admin);
    await page.goto(`/incidencias/${t.id}`);
    await page.locator('[aria-label="Acciones"]').getByRole('button', { name: 'Editar', exact: true }).click();
    const panel = page.getByRole('region', { name: 'Editar incidencia' });
    await panel.getByLabel('Título').fill(`Ruido fuerte en rodamiento ${RUN}`);
    await panel.getByLabel('Prioridad').selectOption('URGENT');
    await panel.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(`Ruido fuerte en rodamiento ${RUN}`);
    const timeline = page.locator('ol.timeline').last();
    await expect(timeline).toContainText('Edición');
    await expect(timeline).toContainText('Prioridad: Normal → Urgente');
  });

  test('H07 El autor da de baja un registro de su bitácora, con motivo', async ({ page }) => {
    const asset = await newAsset('H07B');
    const t = await advance(await newTicket(USERS.tech, asset.id), 'IN_PROGRESS');
    const tech = await api(USERS.tech);
    const text = `Registro equivocado ${RUN}`;
    await ok(await tech.post('work-logs', { data: { ticketId: t.id, description: text } }), 201);
    await signIn(page, USERS.tech);
    await page.goto(`/incidencias/${t.id}`);
    await expect(page.getByText(text)).toBeVisible();
    await page.getByRole('button', { name: 'Dar de baja' }).click();
    const confirm = page.getByRole('group', { name: 'Dar de baja el registro' });
    await expect(confirm.getByRole('button', { name: 'Confirmar baja' })).toBeDisabled();
    await confirm.getByLabel(/Motivo/).fill('Lo registré en la incidencia equivocada');
    await confirm.getByRole('button', { name: 'Confirmar baja' }).click();
    await expect(page.getByText(text)).toBeHidden();
    // Queda en la API como dado de baja, con su motivo.
    const all = await ok<{ items: { description: string; isActive: boolean }[] }>(
      await tech.get(`work-logs?ticketId=${t.id}&includeInactive=true`),
    );
    expect(all.items.find((l) => l.description === text)?.isActive).toBe(false);
  });

  test('H09 Los sitios pasan de 100: la lista pagina y la ficha del activo los busca', async ({ page }) => {
    const admin = await api(USERS.admin);
    const codes: string[] = [];
    for (let i = 0; i < 101; i++) codes.push(`H09-${String(i).padStart(3, '0')}-${RUN}`);
    await Promise.all(codes.map((siteCode) => admin.post('sites', { data: { siteCode, name: `Sitio ${siteCode}` } })));
    const asset = await newAsset('H09S');
    await signIn(page, USERS.admin);
    // Listado de sitios: más de 100 coincidencias → paginador.
    await page.goto('/sitios');
    await page.getByLabel('Buscar sitios').fill(`-${RUN}`);
    await page.getByRole('button', { name: 'Buscar' }).click();
    const pager = page.getByRole('navigation', { name: 'Páginas' });
    await expect(pager).toContainText('1–100 de');
    await pager.getByRole('button', { name: 'Siguiente' }).click();
    await expect(pager).toContainText('101–');
    // Ficha del activo: el último sitio (fuera de los primeros 100) se encuentra con el buscador.
    const last = codes[codes.length - 1];
    await page.goto(`/activos/${asset.id}`);
    await page.getByRole('tab', { name: 'Sitios' }).click();
    await page.getByLabel('Buscar sitio').fill(last);
    await page.getByRole('checkbox', { name: new RegExp(last) }).check();
    await page.getByRole('button', { name: 'Guardar sitios' }).click();
    await expect(page.getByText('Sitios guardados.')).toBeVisible();
    const linked = await ok<{ siteCode: string }[]>(await admin.get(`assets/${asset.id}/sites`));
    expect(linked.map((s) => s.siteCode)).toEqual([last]);
  });
});
