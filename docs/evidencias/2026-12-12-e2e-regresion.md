# Regresión E2E (Playwright) – 12/12/2026

Suite `e2e/` contra el entorno local en modo demo (Nginx con la plantilla del frontend, los 3 servicios y PostgreSQL), con base de datos limpia, después de corregir DEF-02 a DEF-09 y aplicar las optimizaciones (ver `docs/defectos.md` y `2026-12-12-optimizacion.md`). Reporte HTML completo: `2026-12-12-e2e-playwright-report.html`.

Ejecución del 12-12-2026, 5:56:03 p. m. (America/Santiago), 46 casos: 43 pasan, 0 fallan, 3 no automatizados.

| Caso | Resultado | Duración | Observación |
| --- | --- | --- | --- |
| CP-03 Ruta protegida sin sesión redirige al inicio de sesión | Pasa | 0.4 s |  |
| CP-04 El menú del técnico no muestra opciones de administración | Pasa | 1.2 s |  |
| CP-05 El auditor consulta reportes y auditoría pero no puede modificar | Pasa | 0.7 s |  |
| CP-06 La API rechaza una llamada sin identidad con 401 y problem+json | Pasa | 0.0 s |  |
| CP-07 Un técnico no ve tickets ajenos pero sí los que reportó | Pasa | 0.1 s |  |
| CP-08 Un técnico no puede crear usuarios (403) | Pasa | 0.0 s |  |
| CP-09 Las rutas internas no se publican y exigen clave de servicio | Pasa | 0.0 s |  |
| CP-18 Registro de un activo | Pasa | 0.9 s |  |
| CP-19 Código de activo duplicado | Pasa | 1.5 s |  |
| CP-20 Cambio de estado e historial con usuario, fecha y valores | Pasa | 1.4 s |  |
| CP-21 Campos obligatorios del formulario de activo | Pasa | 1.3 s |  |
| CP-22 Búsqueda y filtro del listado de activos | Pasa | 1.5 s |  |
| CP-23 Baja lógica de un activo | Pasa | 1.5 s |  |
| CP-24 El auditor consulta el historial de un activo sin poder editarlo | Pasa | 1.4 s |  |
| CP-25 El técnico reporta una incidencia NORMAL | Pasa | 2.4 s |  |
| CP-26 Incidencia EMERGENCY destacada y con aviso | Pasa | 1.5 s |  |
| CP-27 El administrador asigna y el técnico la ve en su lista | Pasa | 2.5 s |  |
| CP-28 Ciclo completo: ejecución, solicitud de cierre y aprobación | Pasa | 1.4 s |  |
| CP-29 Transición inválida: cerrar una incidencia abierta | Pasa | 1.3 s |  |
| CP-30 Cancelación auditada con motivo | Pasa | 1.5 s |  |
| CP-31 Incidencia sobre un activo inexistente o dado de baja | Pasa | 0.0 s |  |
| CP-32 Edición concurrente del mismo ticket (bloqueo optimista) | Pasa | 0.0 s |  |
| CP-33 Reportar una incidencia desde un celular (390×844) | Pasa | 2.1 s |  |
| CP-35 Bitácora vinculada al ticket y al activo | Pasa | 2.7 s |  |
| CP-36 Bitácora sin ningún vínculo | Pasa | 0.0 s |  |
| CP-37 Edición de bitácora con revisión | Pasa | 1.6 s |  |
| CP-38 Filtro de bitácoras por activo | Pasa | 0.0 s |  |
| CP-39 Reporte de fallas por activo con datos conocidos | Pasa | 1.4 s |  |
| CP-40 Tiempo promedio de respuesta (horas fijas 10:00–10:10 y 11:00–11:30) | No automatizado | 0.0 s |  |
| CP-41 Tiempo promedio de reparación (cierres a las 12:10 y 12:30) | No automatizado | 0.0 s |  |
| CP-42 El auditor filtra los reportes por rango de fechas | Pasa | 1.0 s |  |
| CP-43 Aviso por correo ante una emergencia | Pasa | 0.2 s |  |
| CP-45 Consulta y filtro de avisos por estado | Pasa | 1.3 s |  |
| CP-46 Alta de usuario con rol técnico | Pasa | 1.5 s |  |
| CP-47 Alta de usuario con correo ya registrado | Pasa | 1.4 s |  |
| CP-48 Baja lógica de un usuario con tickets históricos | Pasa | 0.0 s |  |
| CP-49 Alta de plan preventivo mensual | Pasa | 2.4 s |  |
| CP-50 Una segunda ejecución del mismo período se rechaza | No automatizado | 0.0 s |  |
| CP-51 El técnico completa una ejecución preventiva con bitácora | Pasa | 1.2 s |  |
| CP-52 Alta de un repuesto con stock y stock mínimo | Pasa | 1.5 s |  |
| CP-53 Alerta visual de stock bajo el mínimo | Pasa | 1.4 s |  |
| CP-54 Subir y descargar un PDF idéntico | Pasa | 1.4 s |  |
| CP-55 Archivo no permitido o sobre el límite | Pasa | 2.3 s |  |
| CP-56 Un técnico descarga pero no puede dar de baja documentos | Pasa | 1.3 s |  |
| CP-57 Alta de un sitio | Pasa | 1.4 s |  |
| CP-58 Asociar un activo a dos sitios | Pasa | 2.4 s |  |
