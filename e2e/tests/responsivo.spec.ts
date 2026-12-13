import { expect, test, type Page } from '@playwright/test';
import { newAsset, newTicket, RUN, signIn, USERS, nav } from './support';

/** Ancho de página mayor que la pantalla = hay que desplazarse de lado (lo que no debe pasar). */
const pageWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

test.describe('RNF Uso en teléfonos', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('RESP-01 En un teléfono el menú se abre con «Menú» y las páginas no se desplazan de lado', async ({
    page,
  }) => {
    const asset = await newAsset('RS');
    const ticket = await newTicket(USERS.tech, asset.id, 'URGENT', `Teléfono ${RUN}`);
    await signIn(page, USERS.admin);

    // El menú lateral está plegado detrás del botón «Menú» y se cierra al navegar.
    await expect(nav(page, 'Incidencias')).toBeHidden();
    await page.getByRole('button', { name: 'Menú' }).click();
    await nav(page, 'Incidencias').click();
    await expect(page).toHaveURL(/\/incidencias$/);
    await expect(nav(page, 'Incidencias')).toBeHidden();

    // Cada incidencia es una tarjeta con el nombre de cada dato junto a su valor.
    const row = page.getByRole('row').filter({ hasText: ticket.code });
    await expect(row.locator('td[data-label="Prioridad"]')).toHaveText('Urgente');
    expect(await pageWidth(page)).toBeLessThanOrEqual(390);

    for (const path of ['/panel', '/preventivos', '/activos', '/usuarios', '/auditoria', '/reportes']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await pageWidth(page), path).toBeLessThanOrEqual(390);
    }
  });
});
