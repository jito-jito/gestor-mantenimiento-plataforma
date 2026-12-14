# Pruebas de optimización – 12/12/2026

Se aplicaron dos ajustes, cada uno con medición antes y después. Los índices en PostgreSQL bajaron el p95 del listado de incidencias de 65 a 25 ms y el uso de CPU de la base de 68 % a 22 %. La compresión y la caché en Nginx bajaron la descarga de la app en AWS de 584 KB a 166 KB por visita nueva, y a 0 KB en las visitas siguientes.

## 1. API: índices para el listado de incidencias y los reportes (CP-12)

**Escenario.** El objetivo es medir la carga de un año de operación. La base tiene 50.000 incidencias repartidas en 12 meses y 2.000 activos. La carga es [k6](../../perf/k6-api.js) con 10 usuarios virtuales durante 60 s; cada uno recorre 4 endpoints de lectura con 1 s de pausa. Se ejecuta en modo demo, en el entorno local con los 3 servicios, Nginx y PostgreSQL 16, sobre 2 núcleos y 8 GB. En AWS la API exige un token de Entra ID por usuario, así que la carga se mide en local con el mismo código. CPU y memoria se toman cada segundo de `/proc` (100 % = un núcleo).

**Problema encontrado.** El listado de incidencias ordenaba toda la tabla por prioridad en cada página (Seq Scan + Sort de 50.000 filas, 19,8 ms por consulta). Los reportes convertían `created_at` a fecha de Chile fila por fila, lo que impedía usar índices.

**Ajuste** (commit `perf(tickets): indexes for the incident list order and the RF-04 date range`, repo `maintenance-service`):
- Índice de expresión `(rango de prioridad, created_at DESC)`, el mismo orden del listado. La primera página se lee del índice: 0,06 ms por consulta.
- Índice `tickets_created_idx` y filtro de reportes reescrito como rango de instantes. Cubre los mismos días de Chile y usa el índice.

| Endpoint | p95 antes | p95 después | Promedio antes | Promedio después |
| --- | --- | --- | --- | --- |
| `GET /v1/tickets` (listado) | 65 ms | 25 ms | 31 ms | 10 ms |
| `GET /v1/reports/summary` | 73 ms | 25 ms | 40 ms | 12 ms |
| `GET /v1/tickets?status=OPEN&priority=URGENT` | 27 ms | 25 ms | 12 ms | 12 ms |
| `GET /v1/assets?q=…` | 19 ms | 15 ms | 7 ms | 7 ms |

| Recurso durante la carga | Antes | Después |
| --- | --- | --- |
| CPU de PostgreSQL (promedio / máximo) | 68 % / 88 % | 22 % / 36 % |
| CPU de Maintenance Service (promedio / máximo) | 5 % / 12 % | 7 % / 13 % |
| Memoria de PostgreSQL (máximo) | 709 MB | 737 MB |
| Peticiones por segundo · errores | 36,4 · 0 % | 38,3 · 0 % |

**Estrés después del ajuste** (30 usuarios, sin pausa): 280 peticiones por segundo, 0 % de errores, p95 entre 33 y 194 ms según el endpoint. El límite es PostgreSQL, que usa los 2 núcleos (145 % de CPU en promedio). Queda como recomendación siguiente evitar el `count(*)` completo en cada página del listado.

Los resultados completos de k6 están en `k6/2026-12-12-before.json`, `k6/2026-12-12-after.json` y `k6/2026-12-12-stress-after.json`. El objetivo del plan (p95 < 2 s, errores < 1 %) se cumple en todos los casos.

## 2. Frontend: compresión y caché en Nginx (medido en AWS)

**Escenario.** Sitio desplegado en AWS (API Gateway → EC2 → Nginx). Se midió desde un navegador en Chile con `fetch` sin caché, 5 veces por archivo, usando la mediana.

**Problema encontrado.** Nginx entregaba `main.js` sin comprimir (577 KB en cada visita) y sin `Cache-Control`, así que el navegador volvía a validar todo en cada visita.

**Ajuste** (commit `perf(nginx): gzip and one-year cache for content-hashed bundles`, repo `frontend`): gzip para JS, CSS y JSON, y caché de un año (`immutable`) para los archivos con hash en el nombre. `index.html` queda en `no-cache`, para que un despliegue nuevo se vea de inmediato.

| Archivo | Transferido antes | Transferido después | Compresión | Cache-Control después |
| --- | --- | --- | --- | --- |
| `main-*.js` | 578 KB | 163 KB (−72 %) | gzip | `public, max-age=31536000, immutable` |
| `styles-*.css` | 6 KB | 2 KB | gzip | `public, max-age=31536000, immutable` |
| `index.html` | 2 KB | 1 KB | gzip | `no-cache` |
| Visita siguiente (JS y CSS) | 584 KB | 0 KB (desde la caché) | — | — |

El tiempo de descarga de `main.js` fue de 178 ms antes y después, porque en una conexión rápida domina la latencia, no el tamaño. La mejora se nota en redes lentas: en 4G a 10 Mbit/s, 578 KB tardan unos 0,46 s y 163 KB unos 0,13 s (cálculo por ancho de banda). La primera carga en AWS después del ajuste fue de 178 ms hasta DOMContentLoaded y 591 ms hasta load.

## 3. Consumo en el EC2 (t3.small, 2 GB) después del despliegue

| Contenedor | CPU en reposo | Memoria |
| --- | --- | --- |
| frontend (Nginx) | 0 % | 4 MB |
| asset-service | 0 % | 38 MB |
| maintenance-service | 0 % | 45 MB |
| notification-service | 0 % | 45 MB |
| postgres | 0 % | 31 MB |

La instancia usa 684 MB de 1.909 MB, así que hay margen para la carga del curso.
