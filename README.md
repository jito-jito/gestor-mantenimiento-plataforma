# Gestor de Mantenimiento de Maquinaria Industrial — Plataforma

Plataforma web cloud-native para gestionar el mantenimiento de maquinaria de una planta industrial.
Proyecto del Taller Aplicado de Software (TSY2201), Duoc UC · Grupo 17.

Este repo reúne el entorno local completo, la base de datos local y los documentos del proyecto. El código vive en un repositorio por pieza:

| Repositorio | Contenido | Puerto local |
| --- | --- | --- |
| [gestor-mantenimiento-frontend](https://github.com/jito-jito/gestor-mantenimiento-frontend) | SPA Angular 22, contenedor propio con Nginx | 4200 (`npm start`) · 8080 (Docker) |
| [gestor-mantenimiento-asset-service](https://github.com/jito-jito/gestor-mantenimiento-asset-service) | Activos, sitios, documentación técnica y repuestos (RF-01, RF-08, RF-09, RF-10) | 3001 |
| [gestor-mantenimiento-maintenance-service](https://github.com/jito-jito/gestor-mantenimiento-maintenance-service) | Incidencias, bitácoras, reportes, usuarios y preventivos (RF-02, RF-03, RF-04, RF-06, RF-07) | 3002 |
| [gestor-mantenimiento-notification-service](https://github.com/jito-jito/gestor-mantenimiento-notification-service) | Avisos por correo y registro de entregas (RF-05) | 3003 |
| [gestor-mantenimiento-plataforma](https://github.com/jito-jito/gestor-mantenimiento-plataforma) (este) | docker-compose, PostgreSQL local, documentos y decisiones de arquitectura | 5432 |

Los repos están en GitHub con el prefijo `gestor-mantenimiento-`; en el resto de este documento se nombran sin el prefijo.

Cada microservicio es un proyecto independiente (NestJS 12 + Drizzle ORM), con su propio esquema en PostgreSQL (`assets`, `maintenance`, `notifications`), sus migraciones, su Dockerfile y su CI. Ningún servicio lee el esquema de otro: se comunican por REST.

## Requisitos

- Node.js 24 o superior, con **npm 11** (`npm -v`). Con npm 10 la instalación falla por un error de npm con las dependencias de Vite 8.
- Docker Desktop.
- Los 5 repos clonados como carpetas hermanas:

```
gestor_mantenimiento/
  gestor-mantenimiento-frontend/
  gestor-mantenimiento-asset-service/
  gestor-mantenimiento-maintenance-service/
  gestor-mantenimiento-notification-service/
  gestor-mantenimiento-plataforma/
```

## Levantar todo con Docker

```bash
cd gestor-mantenimiento-plataforma
docker compose up --build
```

Abre http://localhost:8080 y elige un rol en la pantalla de ingreso.

Para verificar que todo quedó funcionando (health de los 3 servicios, frontend, crear y listar un activo a través de Nginx y permisos por rol):

```bash
./scripts/smoke-test.sh     # resultado también en smoke-test.log
```

### Pruebas E2E (Playwright)

`e2e/` automatiza los casos del Plan de Pruebas v1.1 que se ejecutan desde la interfaz o la API (46 casos; cada prueba lleva el id del caso, «CP-18 …»). Corre contra el entorno de Docker en modo demo:

```bash
docker compose up --build -d
cd e2e
npm ci && npx playwright install chromium   # solo la primera vez
npx playwright test                          # reporte HTML: npx playwright show-report
npm run report -- ../docs/evidencias/<fecha>-e2e.md   # tabla caso / resultado / fecha
```

Los defectos encontrados y su corrección están en `docs/defectos.md` (y `docs/defectos-jira.csv` para importarlos en Jira).

## Desplegar en AWS (EC2 del Learner Lab)

Una instancia EC2 (Amazon Linux 2023) corre los 5 contenedores; solo Nginx publica el puerto 80. Delante va una HTTP API de API Gateway, que da la URL con HTTPS (el Learner Lab no permite CloudFront) y agrega el header `X-Origin-Verify` con un secreto; Nginx rechaza con 403 lo que llegue sin ese header, así nadie entra por HTTP directo a la instancia.

En la instancia (el secreto solo la primera vez; queda guardado en `.env`, que no se versiona):

```bash
curl -fsSL https://raw.githubusercontent.com/jito-jito/gestor-mantenimiento-plataforma/main/scripts/deploy-ec2.sh | ORIGIN_VERIFY_SECRET=<secreto> BACKUP_BUCKET=<bucket> bash
```

El mismo comando, sin las variables (quedan en `.env`), despliega los commits nuevos. El Learner Lab apaga la instancia al terminar la sesión; al iniciarla de nuevo, los contenedores vuelven solos y la IP elástica se mantiene.

### Respaldo y recuperación (RNF-05, CP-59)

Con `BACKUP_BUCKET`, el despliegue instala un timer de systemd que corre `scripts/backup-db.sh` todos los días a las 03:00 de Chile: `pg_dump` de la base completa a `s3://<bucket>/postgres/`. Si la instancia estaba apagada a esa hora, el respaldo corre al encenderla. El bucket es privado y borra los respaldos de más de 14 días.

```bash
sudo scripts/backup-db.sh                  # respaldo inmediato
sudo scripts/restore-db.sh latest          # prueba de recuperación: restaura en otra base y compara filas y md5 de cada tabla
sudo scripts/restore-db.sh latest --live   # reemplaza la base en uso (detiene los servicios mientras restaura)
```

## Desarrollar una pieza

```bash
# 1. Solo la base de datos
cd gestor-mantenimiento-plataforma && docker compose up -d postgres

# 2. Un servicio (aplica sus migraciones al iniciar)
cd ../gestor-mantenimiento-asset-service && cp .env.example .env && npm install && npm run start:dev

# 3. Frontend (el proxy envía /api/v1/* a los servicios locales)
cd ../gestor-mantenimiento-frontend && npm install && npm start     # http://localhost:4200
```

## Estado del avance

| Funcionalidad | Estado |
| --- | --- |
| RF-01 Activos: listar, buscar, crear, editar (bloqueo optimista), dar de baja e historial | API y pantalla operativas |
| RF-02 Incidencias: reportar, asignar, iniciar, enviar a aprobación, aprobar o rechazar el cierre, cancelar e historial. El técnico ve las asignadas y las que reportó (CP-07) | API y pantalla operativas |
| RF-03 Bitácoras en incidencias y ejecuciones preventivas, con versiones de cada edición | API y pantalla operativas |
| RF-04 Reportes: indicadores por período (incidencias por estado, fallas por activo, tiempos de respuesta y reparación, cumplimiento preventivo) y reportes guardados | API y pantalla operativas |
| RF-05 Avisos por correo: intentos de entrega, aviso manual, reenvío y anulación; cola de salida en Mantenimiento con reintentos (1, 2, 4, 8 y 16 min) | API y pantalla operativas. En AWS el correo sale de verdad por Resend desde `avisos@notificaciones.vyon.ltda` (probado el 13/12); en local se registra en el log (`MAIL_PROVIDER=log`) |
| RF-06 Usuarios: alta, rol, baja; registro automático en el primer ingreso | API y pantalla operativas |
| RF-07 Preventivos: planes, calendario de ejecuciones, vencidas, ejecución con bitácora | API y pantalla operativas |
| RF-08 Repuestos con stock y stock mínimo | API y pantalla operativas |
| RF-09 Documentos técnicos por activo (PDF, imagen, TXT, DOCX, XLSX; hasta 8 MB), en S3 en AWS | API y pantalla operativas |
| RF-10 Sitios y sitios de cada activo | API y pantalla operativas |
| Auditoría de solo lectura de ambos esquemas | API y pantalla operativas |
| Ingreso con Entra ID (AWS) o modo demostración (local) | Operativo |

Las llamadas entre servicios (`/internal/v1/*`) llevan el header `X-Internal-Key`. En local la clave es la de `docker-compose.yml`; en AWS `deploy-ec2.sh` genera una aleatoria en `.env` (no se versiona).

## Inicio de sesión

| Entorno | Modo | Cómo se entra |
| --- | --- | --- |
| AWS (`docker-compose.prod.yml`) | `AUTH_MODE=entra` | Microsoft Entra ID, tenant «Gestor Mantenimiento G17». El frontend usa MSAL y envía el access token; cada servicio valida firma, emisor, audiencia y vencimiento, y toma el rol del claim `roles` |
| Local (`docker compose up`, `npm start`) | `AUTH_MODE=demo` | Ingreso «Ver como» por rol. Los servicios confían en `X-Demo-Role` y `X-Demo-User`. **No es seguro**: solo para desarrollo, nunca con datos reales |

Usuarios con acceso (la aplicación exige un rol asignado):

| Usuario | Rol |
| --- | --- |
| Cuenta institucional de Sergio (invitado en el tenant) | ADMIN |
| `tecnico.demo@gestormantg17.onmicrosoft.com` | TECHNICIAN |
| `auditor.demo@gestormantg17.onmicrosoft.com` | AUDITOR |

Para dar acceso a otra persona, el administrador la crea en la pantalla **Usuarios** de la plataforma con su correo y su rol: Maintenance la invita a Entra ID (le llega un correo de invitación) y le asigna el rol en la aplicación. Al aceptar la invitación entra con su propio correo. Cambiar el rol en la plataforma también lo cambia en Entra ID, y darla de baja le quita el rol en Entra ID, así que ya no puede iniciar sesión (sigue en el tenant, sin acceso a esta aplicación). Además, la API rechaza con 403 a un usuario dado de baja desde la llamada siguiente, aunque su token aún no venza. Cómo queda todo si Entra ID o la base fallan a mitad de camino: README de `maintenance-service`, «Consistencia entre Entra ID y la base». Sin la integración configurada, el acceso se da a mano: Entra ID › Aplicaciones empresariales › Gestor Mantenimiento SPA › Usuarios y grupos › Agregar asignación. Para volver al ingreso de demostración en AWS: `AUTH_MODE=demo` en `.env` y desplegar de nuevo.

### Correo real de los avisos (RF-05, una vez)

Amazon SES no está habilitado en el Learner Lab, así que los avisos salen por [Resend](https://resend.com) desde `avisos@notificaciones.vyon.ltda` (dominio verificado en Resend). Se guarda la API key en SSM desde CloudShell y se despliega de nuevo; `deploy-ec2.sh` la lee y activa `MAIL_PROVIDER=resend` en el Notification Service. Sin la clave el despliegue se detiene con un mensaje que lo explica, en vez de marcar avisos como enviados sin que salga ningún correo. «Enviado» significa que Resend aceptó el correo, no que llegó al buzón.

```bash
read -rsp "API key de Resend: " K; echo; aws ssm put-parameter --name /gestor-mantenimiento/resend-api-key --type SecureString --value "$K" --overwrite >/dev/null && echo guardado; unset K
```

### Conectar la creación de usuarios con Entra ID (una vez)

1. En Entra ID, registrar la aplicación **Gestor Mantenimiento Directorio** (solo cuentas de este directorio, sin URI de redirección).
2. En *Permisos de API* › Microsoft Graph › *Permisos de aplicación*, agregar `User.Invite.All`, `User.Read.All`, `Application.Read.All` y `AppRoleAssignment.ReadWrite.All`, y pulsar **Conceder consentimiento de administrador**.
3. En *Certificados y secretos*, crear un secreto de cliente y guardarlo en SSM desde CloudShell (no se copia a ningún archivo ni chat):
   ```bash
   aws ssm put-parameter --name /gestor-mantenimiento/directory-client-id --type String --value <id de aplicación (cliente)>
   aws ssm put-parameter --name /gestor-mantenimiento/directory-client-secret --type SecureString --value '<secreto>'
   ```
4. Desplegar de nuevo: `deploy-ec2.sh` lee ambos parámetros y activa `DIRECTORY_PROVIDER=graph` en Maintenance. Sin ellos, la creación de usuarios funciona como antes (solo en la plataforma).

## Convenciones

- Código, nombres de archivos y commits en inglés. Textos de la interfaz en español de Chile.
- Errores de API en `application/problem+json` (RFC 9457), con `X-Request-Id` en cada respuesta.
- Bajas lógicas en todos los recursos: ningún endpoint borra datos.
- Versiones por semana con tags anotados (`v0.5` = semana 5, …) en cada repo.
- Detalle de dominio, contrato y decisiones abiertas: `CLAUDE.md`. Documentos del curso: `docs/`.
