# Evidencia: inicio de sesión con Entra ID y permisos por rol (12/12/2026)

Entorno: AWS Learner Lab (EC2 + Docker Compose detrás de API Gateway,
`https://gdc5xiphm8.execute-api.us-east-1.amazonaws.com`), con `AUTH_MODE=entra` en el frontend y en los tres servicios.
Commits: frontend `b533c81`, asset-service `d6f1a1e`, maintenance-service `e6bdd89`, notification-service `76a9edf`, plataforma `3063d44`.

## Configuración en Entra ID

- Tenant «Gestor Mantenimiento G17» (`752c90c6-213c-4c0e-9f42-527bc610cef5`).
- App «Gestor Mantenimiento SPA» (`5874f4fd-63de-4cc6-9c3f-22e645852815`), plataforma SPA (Authorization Code + PKCE), solo cuentas del tenant.
- App Roles: `ADMIN` (Administrador de planta), `TECHNICIAN` (Técnico), `AUDITOR` (Auditor).
- Scope `api://5874f4fd-63de-4cc6-9c3f-22e645852815/access_as_user`; «Asignación requerida» activa.
- Asignaciones: cuenta institucional de Sergio → ADMIN; `tecnico.demo` → TECHNICIAN; `auditor.demo` → AUDITOR.

## Pruebas sin sesión (desde CloudShell)

| Petición | Esperado | Obtenido |
| --- | --- | --- |
| `GET /config.json` | `authMode: entra` | `entra`, tenant y app correctos |
| `GET /api/v1/assets` sin token | 401 | 401 |
| `GET /api/v1/assets` con `X-Demo-Role: ADMIN` (ingreso de demostración) | 401 | 401 |
| `GET /api/v1/assets` con un token inventado | 401 | 401 |
| «Iniciar sesión con Microsoft» | Redirige al login del tenant | `login.microsoftonline.com/752c90c6-…/oauth2/v2.0/authorize` con el client id y el scope de la API |

## Pruebas con sesión

| Usuario | Esperado | Obtenido |
| --- | --- | --- |
| Sergio (ADMIN) | Nombre y rol desde el token; menú completo; Activos con «Nuevo activo» y «Dar de baja» | «SERGIO SANHUEZA OSORIO · Administrador de planta»; listado cargado desde la API (token aceptado); acciones de gestión visibles |
| Técnico de prueba (TECHNICIAN) | Inicio en Mis tareas; sin Usuarios, Avisos, Reportes ni Auditoría; Activos solo lectura | Inicio en Mis tareas; menú de 6 secciones; Activos carga sin acciones de gestión |
| Técnico de prueba, URL `/usuarios` escrita a mano | Sin permiso | Redirige a «Sin permiso» |

La validación del token en los servicios (firma, emisor, audiencia, vencimiento, rol, 403 por rol) está cubierta además
por 10 pruebas automáticas en `src/common/request-context.spec.ts` de cada servicio.
