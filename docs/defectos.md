# Registro de defectos (S8)

Al 13/12/2026 hay 14 defectos registrados: los 14 están corregidos y la regresión E2E pasa completa (45 de 45 casos automatizados). Este archivo es la fuente para cargarlos en Jira; `defectos-jira.csv` tiene los mismos datos en el formato de importación CSV de Jira.

Cada defecto lleva las dos clasificaciones que pide la pauta:

- **Gravedad** (qué tan grave es la falla): Crítica · Alta · Media · Baja.
- **Impacto** (a quién y qué afecta): Alto (todos los usuarios o una función central) · Medio (un rol o una función secundaria) · Bajo (cosmético o con alternativa simple).

Cada corrección se hizo en un commit propio, con el id del defecto en el mensaje (`fix(...): DEF-0X ...`), en el repo que indica la tabla.

| Id | Defecto | Gravedad | Impacto | Detectado en | Corrección | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| DEF-01 | Nginx respondía la SPA (200) en `/internal` y en rutas `/api` desconocidas, en vez de 404 | Alta | Alto: expone desde Internet que existen rutas internas; afecta la seguridad de todo el sistema | CP-09, prueba manual en AWS (12/12) | `frontend`: Nginx responde 404 problem+json en `/internal` y `/api/*` desconocidas | Corregido y verificado en AWS |
| DEF-02 | El técnico podía agregar y editar la bitácora de una incidencia ya enviada a aprobación | Media | Medio: el administrador aprueba un registro que puede cambiar; afecta a ADMIN y TECHNICIAN en RF-02 y RF-03 | Prueba manual en AWS (INC-1, 12/12) | `maintenance-service`: la API responde 422 si el técnico escribe fuera de Asignada o En curso. `frontend`: oculta el formulario | Corregido |
| DEF-03 | El historial de la incidencia mostraba «Asignada → Asignada» | Baja | Bajo: lectura confusa del historial, sin pérdida de datos | Prueba manual en AWS (INC-1, 12/12) | `frontend`: cada evento muestra su cambio de estado («Asignación de técnico (Abierta → Asignada)») | Corregido |
| DEF-04 | La búsqueda de Activos, Sitios, Repuestos, Usuarios y Avisos recargaba la página y no filtraba | Alta | Alto: la búsqueda de 5 listados no funcionaba para ningún rol | CP-22 (E2E, ejecución 1) | `frontend`: el formulario de búsqueda ya no se envía de forma nativa | Corregido |
| DEF-05 | El historial del activo mostraba el id técnico del usuario y no los valores anterior y nuevo | Media | Medio: ADMIN y AUDITOR no podían saber quién cambió qué | CP-20 y CP-24 (E2E, ejecución 1) | `frontend`: nombre del usuario y «Campo: anterior → nuevo» por cada cambio | Corregido |
| DEF-06 | El listado de activos no tenía filtro por estado | Baja | Bajo: se podía buscar por texto, pero no filtrar por estado | CP-22 paso 2 (E2E, ejecución 1) | `asset-service`: parámetro `status`. `frontend`: selector de estado | Corregido |
| DEF-07 | Las bitácoras no se veían desde la ficha del activo | Media | Medio: no se podía consultar el historial técnico de un equipo en un solo lugar | CP-35 (E2E, ejecución 1) | `frontend`: pestaña «Bitácoras» en la ficha del activo | Corregido |
| DEF-08 | Un sitio no mostraba qué activos tiene | Baja | Bajo: el vínculo existía, pero solo se veía desde el activo | CP-58 (E2E, ejecución 1) | `asset-service`: `GET /v1/sites/{id}/assets`. `frontend`: «Ver activos» en cada sitio | Corregido |
| DEF-09 | Los selectores de activo de «Reportar incidencia» y «Nuevo plan» mostraban solo los primeros 100 activos | Media | Alto: con más de 100 activos no se podía reportar una falla ni planificar sobre la mayoría de los equipos | Prueba de carga con 2.000 activos (CP-25 y CP-49 fallaron con ese volumen) | `frontend`: campo «Buscar activo» que filtra en la API por código o nombre | Corregido |
| DEF-10 | Al crear un usuario con un correo nuevo, la invitación a Entra ID se enviaba, pero la asignación del rol fallaba («Not a valid reference update») y la plataforma no guardaba al usuario | Alta | Alto: el administrador no podía dar acceso a personas nuevas, y el correo quedaba invitado en Entra ID sin rol | Prueba manual en AWS de la creación de usuarios conectada a Entra ID (12/12, correos Gmail y Hotmail) | `maintenance-service`: reintenta la asignación del rol unos 15 s (esperas de 1 a 5 s) mientras la cuenta invitada se propaga en Entra ID; si no lo logra, responde 503 sin guardar nada. Pruebas unitarias con una cuenta que tarda en propagarse | Corregido |
| DEF-11 | En Incidencias, «Todos los estados» no mostraba las cerradas ni las canceladas | Media | Medio: ADMIN y AUDITOR no encontraban incidencias terminadas desde el listado | Revisión de la interfaz por el equipo (13/12) | `frontend`: «Todos los estados» (por defecto) pide también las incidencias cerradas y canceladas. Nuevo caso E2E «DEF-11» | Corregido |
| DEF-12 | En la ficha del activo, pestaña Sitios, cada checkbox ocupaba todo el ancho y quedaba lejos del nombre del sitio | Baja | Bajo: la pantalla se veía rota, pero funcionaba | Revisión de la interfaz por el equipo (13/12) | `frontend`: los checkbox mantienen su tamaño y quedan junto a su etiqueta, una fila por sitio | Corregido |
| DEF-13 | Un usuario dado de baja en la plataforma seguía pudiendo usar la API: solo `/users/me` revisaba la baja, y su rol en Entra ID seguía asignado | Alta | Alto: una persona sin acceso podía seguir leyendo y registrando datos llamando la API directamente mientras su token fuera válido, y volver a iniciar sesión | Revisión del código por el equipo (observación H02, 13/12) | `maintenance-service`: `ActiveUserGuard` responde 403 en todos los endpoints a un usuario dado de baja, desde la llamada siguiente; la baja le quita en Entra ID todos los roles de la aplicación (si Entra ID no responde, 503 y el usuario sigue activo). Pruebas de servicio y unitaria de Graph | Corregido |
| DEF-14 | Si faltaba la clave de Resend, el servicio de avisos pasaba en silencio al modo «log» y marcaba los avisos como enviados sin que saliera ningún correo | Baja | Bajo: no ocurrió en AWS, pero un error de configuración habría ocultado que nadie recibía avisos | Revisión del código por el equipo (observación H01, 13/12) | `notification-service`: un proveedor pedido que no puede funcionar detiene el servicio al iniciar, y el log dice qué proveedor usa; `plataforma`: producción exige `MAIL_PROVIDER` y el despliegue se detiene sin la clave en SSM | Corregido |

## Ejecuciones de la suite E2E

| Ejecución | Fecha | Resultado | Qué pasó |
| --- | --- | --- | --- |
| 1 | 12/12/2026 16:02 | 36 pasan, 7 fallan, 3 no automatizados | 5 fallas eran defectos (DEF-04 a DEF-08). Las otras 2 eran errores de la propia prueba (CP-32 enviaba una descripción de 1 carácter; CP-38 usaba un técnico donde la regla exige un administrador) y se corrigieron en la prueba |
| 2 | 12/12/2026 16:09 | 43 pasan, 0 fallan, 3 no automatizados | Tras corregir DEF-02 a DEF-08. Reporte reemplazado por la ejecución 3 |
| 3 (regresión final) | 12/12/2026 17:56 | 43 pasan, 0 fallan, 3 no automatizados | Tras DEF-09 y las optimizaciones (índices, gzip). Base de datos limpia. Detalle por caso en `evidencias/2026-12-12-e2e-regresion.md` |

Después de la regresión final se agregó la creación de usuarios conectada a Entra ID (RF-06): la suite E2E se volvió a ejecutar en local (43 de 43) y el flujo se probó en AWS, donde apareció DEF-10. Tras corregirlo, el usuario de prueba se creó, recibió la invitación, la aceptó e ingresó como técnico (13/12).

La revisión de la interfaz del 13/12 encontró DEF-11 y DEF-12 y pidió dos mejoras que se aplicaron: calendario mensual de preventivos (angular-calendar) y una pasada de espaciado y estilos. La regresión posterior, con base de datos limpia, pasa 44 de 44 casos automatizados (se agregó el caso DEF-11). Queda como mejora para la evaluación final que un activo tenga un solo sitio obligatorio: hoy el diseño (arquitectura v2.5 y CP-58) permite varios. Después se agregó la versión para teléfono (caso RESP-01).

Una revisión del código del 13/12 dejó 14 observaciones (H01 a H14) para validar. El equipo confirmó y corrigió H02 (DEF-13) y H01 (DEF-14); la regresión posterior, con base de datos limpia, pasa 45 de 45. Las demás observaciones siguen en revisión.

## Observaciones al Plan de Pruebas (para la v1.2)

- **CP-40 y CP-41** necesitan horas fijas (10:00, 10:10, 11:30, 12:10…). La API usa la hora del servidor, así que no se automatizan en E2E; se prueban sembrando fechas en la base.
- **CP-50** supone que una ejecución preventiva se registra a mano. En la arquitectura v2.5 el plan genera las ejecuciones (una por fecha), así que el caso debe reescribirse.
- **CP-55** dice «mayor al límite (10 MB)»; el límite implementado es 8 MB (decisión abierta del repo `plataforma`). La prueba usa 9 MB.
