import {
  expect,
  request as playwrightRequest,
  type APIRequestContext,
  type APIResponse,
  type Page,
} from '@playwright/test';

/** Usuarios del modo demo. Los tres primeros son los del botón «Entrar como …» del frontend. */
export const USERS = {
  admin: { id: 'demo-admin', role: 'ADMIN', name: 'Ana Rojas', email: 'ana.rojas@demo.local', label: 'Administrador de planta' },
  tech: { id: 'demo-tech', role: 'TECHNICIAN', name: 'Luis Pérez', email: 'luis.perez@demo.local', label: 'Técnico' },
  auditor: { id: 'demo-auditor', role: 'AUDITOR', name: 'Carla Soto', email: 'carla.soto@demo.local', label: 'Auditor' },
  tech2: { id: 'e2e-tech-2', role: 'TECHNICIAN', name: 'Técnico Dos', email: 'tecnico2@demo.local', label: '' },
  tech3: { id: 'e2e-tech-3', role: 'TECHNICIAN', name: 'Técnico Tres', email: 'tecnico3@demo.local', label: '' },
} as const;
export type DemoUser = (typeof USERS)[keyof typeof USERS];

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:8080';

/** Sufijo único por ejecución: los casos crean datos con códigos que no chocan entre corridas. */
export const RUN = Date.now().toString(36).toUpperCase();

/** Entra a la app con el ingreso de demostración y espera el inicio del rol. */
export async function signIn(page: Page, user: DemoUser): Promise<void> {
  await page.goto('/login');
  await page.evaluate(() => sessionStorage.clear());
  await page.goto('/login');
  await page.getByRole('button', { name: `Entrar como ${user.label}` }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

/** Cliente de la API pública (`/api/v1`) con la identidad demo de `user`, o sin identidad. */
export async function api(user?: DemoUser): Promise<APIRequestContext> {
  const headers: Record<string, string> = {};
  if (user) {
    headers['X-Demo-Role'] = user.role;
    headers['X-Demo-User'] = user.id;
    headers['X-Demo-Name'] = encodeURIComponent(user.name);
    headers['X-Demo-Email'] = user.email;
  }
  return playwrightRequest.newContext({ baseURL: `${BASE_URL}/api/v1/`, extraHTTPHeaders: headers });
}

/** Lee el cuerpo JSON y falla con el detalle del problema si el estado no es el esperado. */
export async function ok<T>(response: APIResponse, status = 200): Promise<T> {
  const body = await response.text();
  expect(response.status(), `${response.url()} → ${body}`).toBe(status);
  return (body ? JSON.parse(body) : undefined) as T;
}

export interface Asset {
  id: string;
  assetCode: string;
  version: number;
}
export interface Ticket {
  id: string;
  code: string;
  status: string;
  version: number;
}

/** Crea un activo por API (precondición de varios casos). */
export async function newAsset(prefix: string, name = 'Activo de prueba'): Promise<Asset> {
  const admin = await api(USERS.admin);
  return ok<Asset>(
    await admin.post('assets', { data: { assetCode: `${prefix}-${RUN}`, name, model: 'Modelo E2E' } }),
    201,
  );
}

/** Id de dominio del usuario (lo registra la primera vez, como al entrar a la app). */
export async function userId(user: DemoUser): Promise<string> {
  const ctx = await api(user);
  return (await ok<{ id: string }>(await ctx.get('users/me'))).id;
}

/** Crea una incidencia por API como `user`. */
export async function newTicket(
  user: DemoUser,
  assetId: string,
  priority: 'NORMAL' | 'URGENT' | 'EMERGENCY' = 'NORMAL',
  title = `Falla de prueba ${RUN}`,
): Promise<Ticket> {
  const ctx = await api(user);
  return ok<Ticket>(
    await ctx.post('tickets', { data: { title, description: 'Creada por la suite E2E', priority, assetId } }),
    201,
  );
}

/** Lleva una incidencia por el flujo hasta el estado pedido (asignada al técnico `tech`). */
export async function advance(
  ticket: Ticket,
  to: 'ASSIGNED' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'CLOSED',
  tech: DemoUser = USERS.tech,
): Promise<Ticket> {
  const admin = await api(USERS.admin);
  const worker = await api(tech);
  let t = await ok<Ticket>(
    await admin.post(`tickets/${ticket.id}/assign`, {
      data: { technicianId: await userId(tech), version: ticket.version },
    }),
  );
  if (to === 'ASSIGNED') return t;
  t = await ok<Ticket>(await worker.post(`tickets/${t.id}/start`, { data: { version: t.version } }));
  if (to === 'IN_PROGRESS') return t;
  t = await ok<Ticket>(await worker.post(`tickets/${t.id}/submit`, { data: { version: t.version } }));
  if (to === 'PENDING_APPROVAL') return t;
  return ok<Ticket>(
    await admin.post(`tickets/${t.id}/approve`, { data: { decision: 'APPROVE', version: t.version } }),
  );
}

/** Enlace del menú lateral. */
export const nav = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('link', { name, exact: true });
