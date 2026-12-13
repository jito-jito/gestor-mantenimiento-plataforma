import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { api, newAsset, ok, RUN, signIn, USERS } from './support';

/** PDF mínimo válido, generado en memoria para CP-54. */
function tinyPdf(text: string): Buffer {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length + 35} >>\nstream\nBT /F1 18 Tf 20 70 Td (${text}) Tj ET\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(body.length);
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

test.describe('RF-08 Repuestos', () => {
  test('CP-52 Alta de un repuesto con stock y stock mínimo', async ({ page }) => {
    await signIn(page, USERS.admin);
    await page.goto('/repuestos');
    await page.getByRole('button', { name: 'Nuevo repuesto' }).click();
    await page.getByLabel('Código').fill(`CP52-${RUN}`);
    await page.getByLabel('Nombre').fill('Correa en V');
    await page.getByLabel('Stock', { exact: true }).fill('10');
    await page.getByLabel('Stock mínimo').fill('3');
    await page.getByRole('button', { name: 'Crear repuesto' }).click();
    const row = page.getByRole('row', { name: new RegExp(`CP52-${RUN}`) });
    await expect(row).toContainText('10 unidad');
    await expect(row).toContainText('Disponible');
  });

  test('CP-53 Alerta visual de stock bajo el mínimo', async ({ page }) => {
    const admin = await api(USERS.admin);
    await ok(await admin.post('spare-parts', { data: { partCode: `CP53-${RUN}`, name: 'Rodamiento', stock: 10, minStock: 3 } }), 201);
    await signIn(page, USERS.admin);
    await page.goto('/repuestos');
    const row = page.getByRole('row', { name: new RegExp(`CP53-${RUN}`) });
    await row.getByRole('button', { name: 'Editar' }).click();
    await page.getByLabel('Stock', { exact: true }).fill('2');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(row.locator('.chip[data-low="true"]')).toHaveText('Bajo el mínimo');
  });
});

test.describe('RF-09 Documentos técnicos', () => {
  test('CP-54 Subir y descargar un PDF idéntico', async ({ page }) => {
    const asset = await newAsset('CP54');
    const pdf = tinyPdf(`Manual ${RUN}`);
    await signIn(page, USERS.admin);
    await page.goto(`/activos/${asset.id}`);
    await page.getByRole('tab', { name: 'Documentos' }).click();
    await page.locator('input[type=file]').setInputFiles({ name: 'manual.pdf', mimeType: 'application/pdf', buffer: pdf });
    await page.getByRole('button', { name: 'Subir documento' }).click();
    await expect(page.getByRole('cell', { name: 'manual.pdf' })).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar' }).click()]);
    const path = await download.path();
    expect(sha(readFileSync(path))).toBe(sha(pdf));
  });

  test('CP-55 Archivo no permitido o sobre el límite', async ({ page }) => {
    const asset = await newAsset('CP55');
    await signIn(page, USERS.admin);
    await page.goto(`/activos/${asset.id}`);
    await page.getByRole('tab', { name: 'Documentos' }).click();
    const input = page.locator('input[type=file]');
    // .exe: lo rechaza la API con un mensaje claro.
    await input.setInputFiles({ name: 'setup.exe', mimeType: 'application/x-msdownload', buffer: Buffer.from('MZ fake') });
    await page.getByRole('button', { name: 'Subir documento' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    // Sobre el límite de 8 MB: lo rechaza el formulario antes de enviarlo.
    await input.setInputFiles({ name: 'grande.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(9 * 1024 * 1024, 1) });
    await expect(page.getByRole('alert')).toContainText('supera los 8 MB');
    await expect(page.getByRole('button', { name: 'Subir documento' })).toBeDisabled();
    await expect(page.getByText('Este activo no tiene documentos.')).toBeVisible();
  });

  test('CP-56 Un técnico descarga pero no puede dar de baja documentos', async ({ page }) => {
    const asset = await newAsset('CP56');
    const admin = await api(USERS.admin);
    await ok(
      await admin.post(`assets/${asset.id}/documents`, {
        multipart: { title: 'Plano', file: { name: 'plano.txt', mimeType: 'text/plain', buffer: Buffer.from('plano') } },
      }),
      201,
    );
    await signIn(page, USERS.tech);
    await page.goto(`/activos/${asset.id}`);
    await page.getByRole('tab', { name: 'Documentos' }).click();
    await expect(page.getByRole('button', { name: 'Descargar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Dar de baja' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Subir documento' })).toHaveCount(0);
  });
});

test.describe('RF-10 Sitios', () => {
  test('CP-57 Alta de un sitio', async ({ page }) => {
    await signIn(page, USERS.admin);
    await page.goto('/sitios');
    await page.getByRole('button', { name: 'Nuevo sitio' }).click();
    await page.getByLabel('Código').fill(`CP57-${RUN}`);
    await page.getByLabel('Nombre').fill('Planta Rancagua');
    await page.getByLabel('Dirección').fill('Camino a Machalí 500');
    await page.getByRole('button', { name: 'Crear sitio' }).click();
    await expect(page.getByRole('row', { name: new RegExp(`CP57-${RUN}`) })).toContainText('Planta Rancagua');
  });

  test('CP-58 Asociar un activo a dos sitios', async ({ page }) => {
    const asset = await newAsset('CP58');
    const admin = await api(USERS.admin);
    for (const code of ['CP58A', 'CP58B']) {
      await ok(await admin.post('sites', { data: { siteCode: `${code}-${RUN}`, name: `Sitio ${code}` } }), 201);
    }
    await signIn(page, USERS.admin);
    await page.goto(`/activos/${asset.id}`);
    await page.getByRole('tab', { name: 'Sitios' }).click();
    for (const code of ['CP58A', 'CP58B']) {
      // H09: con muchos sitios, la ficha los busca en la API; los marcados quedan visibles.
      await page.getByLabel('Buscar sitio').fill(`${code}-${RUN}`);
      await page.getByRole('checkbox', { name: new RegExp(`${code}-${RUN}`) }).check();
    }
    await page.getByRole('button', { name: 'Guardar sitios' }).click();
    await expect(page.getByText('Sitios guardados.')).toBeVisible();
    // Cada sitio debe listar el activo.
    await page.goto('/sitios');
    for (const code of ['CP58A', 'CP58B']) {
      await page.getByLabel('Buscar sitios').fill(`${code}-${RUN}`);
      await page.getByRole('button', { name: 'Buscar' }).click();
      await page.getByRole('row', { name: new RegExp(`${code}-${RUN}`) }).getByRole('button', { name: 'Ver activos' }).click();
      await expect(page.locator('tbody')).toContainText(asset.assetCode);
    }
  });
});
