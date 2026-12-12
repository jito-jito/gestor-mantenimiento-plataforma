# Gestor de Mantenimiento — Plataforma

Plataforma de gestión de mantenimiento de maquinaria industrial (proyecto del Taller aplicado de software, TSY2201, Grupo 17).

Este repo reúne lo que no pertenece a una sola pieza: el entorno local completo, la base de datos local, los documentos del curso y las decisiones de arquitectura. **Aquí no hay código de aplicación.**

| Repositorio | Qué es |
| --- | --- |
| [gestor-mantenimiento-frontend](https://github.com/jito-jito/gestor-mantenimiento-frontend) | SPA Angular 22, contenedor Nginx |
| [gestor-mantenimiento-asset-service](https://github.com/jito-jito/gestor-mantenimiento-asset-service) | RF-01, RF-08, RF-09, RF-10 · esquema `assets` · puerto 3001 |
| [gestor-mantenimiento-maintenance-service](https://github.com/jito-jito/gestor-mantenimiento-maintenance-service) | RF-02, RF-03, RF-04, RF-06, RF-07 · esquema `maintenance` · puerto 3002 |
| [gestor-mantenimiento-notification-service](https://github.com/jito-jito/gestor-mantenimiento-notification-service) | RF-05 · esquema `notifications` · puerto 3003 |
| [gestor-mantenimiento-plataforma](https://github.com/jito-jito/gestor-mantenimiento-plataforma) | docker-compose, PostgreSQL local, documentos del curso y decisiones de arquitectura |

Los repos están en GitHub con el prefijo `gestor-mantenimiento-`; en el resto de este documento se nombran sin el prefijo. Los 5 se clonan como carpetas hermanas (`gestor_mantenimiento/gestor-mantenimiento-<repo>`). Un cambio de contrato de la API se hace en el servicio dueño y en `frontend` en commits enlazados (mismo mensaje y referencia al issue de Jira).

## Fuentes de verdad

Viven en la carpeta compartida de Google Drive «Taller aplicado de software»:

- `docs/Arquitectura_Mantenimiento_Industrial_v2_5.docx` (también en Drive): arquitectura, requisitos RF-01 a RF-10, matriz de permisos, endpoints y máquina de estados. Si este archivo y el documento de arquitectura se contradicen, manda la arquitectura; actualiza este archivo.
- `ERD_Mantenimiento_Industria.png`: modelo de datos por esquema.
- `Observaciones Sumativa 1`: observaciones del docente.
- Mockup de interfaz (canvas compartido por el equipo, no público), con pantallas, mapa de navegación y menú lateral por rol.

## Dominio en breve

- **Roles** (App Roles de Entra ID, llegan en el claim `roles` del token): `ADMIN` (administrador de planta), `TECHNICIAN` (técnico) y `AUDITOR` (solo lectura de auditoría y reportes).
- **Requisitos funcionales**: RF-01 activos, RF-02 incidencias (tickets), RF-03 bitácoras, RF-04 reportes y métricas, RF-05 avisos por correo, RF-06 usuarios, RF-07 mantenimiento preventivo, RF-08 repuestos, RF-09 documentación técnica y RF-10 sitios.
- **Incidencia = ticket.** Prioridad `NORMAL | URGENT | EMERGENCY`. Estados: Abierta → Asignada → En curso → Por aprobar → Cerrada, más Cancelada. El rechazo del cierre vuelve a En curso. Cerrada y Cancelada son terminales.
- **Ejecución preventiva**: `PLANNED | IN_PROGRESS | DONE | OVERDUE | CANCELLED`.
- **Entrega de avisos**: `pending | sent | failed | uncertain`, con reenvío manual.
- **Bajas lógicas** en todo: ningún «Eliminar» de la UI borra datos. Se muestra «Dar de baja», «Cancelar» o «Anular», con motivo.
- **Métricas RF-04**: tiempo de respuesta = desde la creación hasta el primer paso a En curso; tiempo de reparación = desde En curso hasta el cierre aprobado.

## Contrato con el backend

- API REST pública vía API Gateway (AWS) y Nginx, con prefijo `/v1`: `/assets`, `/sites`, `/assets/{id}/documents`, `/spare-parts`, `/tickets`, `/tickets/{id}/assign`, `/tickets/{id}/approve`, `/work-logs`, `/preventive-plans`, `/preventive-executions`, `/reports`, `/reports/{id}/results`, `/users`, `/notifications`, `/notifications/{id}/resend`, `/audit/assets` y `/audit/tickets`. Los endpoints `/internal/*` nunca se llaman desde el frontend.
- Errores en `application/problem+json` (RFC 9457). Un interceptor los normaliza a un `Problem` tipado:
  - 400 y 422: errores de validación o de regla, mostrados en el formulario.
  - 401: renovar sesión.
  - 403: «sin permiso».
  - 404: «no existe o no visible».
  - 409: conflicto de versión. Se ofrece recargar y reaplicar.
  - 429: reintentar más tarde.
  - 503: «servicio no disponible». Por ejemplo, Asset caído al crear una incidencia: no se crea y se ofrece reintentar.
- Concurrencia optimista: los `PUT` envían la `version` del recurso.
- Los comandos que se pueden reintentar envían el header `Idempotency-Key` (UUID por intento lógico, no por reintento).
- Cada petición envía `X-Request-Id` para correlación, y se muestra en los mensajes de error para soporte.
- Paginación por cursor u offset acotado: usa siempre el tipo `Page<T>` compartido.
- Las fechas viajan en UTC (ISO 8601) y se muestran en `America/Santiago` con locale `es-CL`.
- Mientras el backend no publique su OpenAPI, los tipos se escriben a mano en `models/` siguiendo el ERD y la sección 7 de la arquitectura. Cuando exista, se generan con `ng-openapi-gen` en `src/app/api/` (no se edita a mano) y se borran los tipos manuales equivalentes.
- No se inventan campos en el frontend: si la UI necesita algo que la API no entrega, se agrega primero al servicio dueño del dato.

## Contenido de este repo

```
docker-compose.yml     # entorno local completo; construye ../gestor-mantenimiento-frontend y ../gestor-mantenimiento-<servicio>
infra/postgres/        # init.sql: un usuario SQL por servicio
docs/                  # documentos v1.x del curso (propuesta, planes, arquitectura) y ADR
```

## Comandos

- `docker compose up --build`: levanta PostgreSQL, los tres servicios y el frontend (http://localhost:8080). Necesita los 5 repos clonados como carpetas hermanas.
- `docker compose up -d postgres`: solo la base, para desarrollar un servicio con `npm run start:dev`.

## Decisiones abiertas

- Tenant de Entra del cliente y App Roles: hasta tenerlos, se trabaja con el ingreso de demostración y `AUTH_MODE=demo`.
- Si el técnico puede reportar incidencias de emergencia (regla de alcance pendiente de negocio).
- Scope de la API en Entra (la URL pública es la del API Gateway).
- Tipos y tamaño máximo de los documentos técnicos (RF-09), para validar en el formulario de subida.
