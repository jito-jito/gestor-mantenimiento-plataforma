# Documentos del proyecto

Aquí van las versiones vigentes de los documentos del curso, para que el docente las revise en el repositorio (criterio de la pauta S6 a S8: documentos de la experiencia 1 actualizados).

| Documento | Versión vigente |
| --- | --- |
| Fundamentación y objetivos | [v1.1](Fundamentacion_y_Objetivos_V1_1.docx) (12/12/2026): despliegue en AWS en lugar de Azure (EC2 + Docker Compose, API Gateway, S3, SSM, Learner Lab US$50); Node.js 24; homologación y factibilidad actualizadas; OE3 a OE5 según lo construido (avisos guardados y reintentados, preventivos sin job, script de despliegue, Playwright y k6) |
| Metodología, tecnologías y arquitectura | [v1.1](Metodologia_Tecnologias_y_Arquitectura_V1_1.docx) (12/12/2026): stack con las versiones reales (Angular 22.3, msal-browser 5.31, Node 24, Vitest 4.1, Playwright 1.63, k6 1.0); componentes AWS; Definition of Done sin OpenAPI; diagrama C4 nivel 2 de AWS; secciones 3.5 a 3.9 alineadas con la Arquitectura v2.5 (ADR-004, 005, 010, 011, 012 y 015; archivos hasta 8 MB) |
| Arquitectura técnica (diagramas C4) | [v2.5](Arquitectura_Mantenimiento_Industrial_v2_5.docx) (12/12/2026): responde la observación sobre avisos (solicitud guardada en `maintenance.notification_requests`, detección por timeout/5xx/circuit breaker y reintento con backoff desde Maintenance, sección 6.4); sin job de preventivos (estado calculado al consultar); infraestructura en AWS (EC2 + Docker Compose, API Gateway, S3, SSM); Entra en tenant propio; ADR-015 y 6 diagramas nuevos |
| Plan de trabajo | [v1.1](Propuesta_Plan_de_Trabajo_V1_1.docx) (12/12/2026): herramientas de cada fase en AWS y versiones reales; estado de cada actividad al 12/12 en Observaciones |
| Plan de pruebas | [v1.1](Plan_de_Pruebas_V1_1.docx) (12/12/2026): CP-07 con precondición y caso de control; CP-40 y CP-41 con datos concretos (promedios de 20 y 90 min); sección 8.5 y CP-59 con el procedimiento de recuperación (RPO ≤ 24 h, RTO ≤ 4 h); entorno de pruebas en AWS |
| Plan de gestión de calidad | [v1.1](Plan_Gestion_Calidad_V1_1.docx) (12/12/2026): instrumentos de medición con el stack construido; registro de resultados completo al 12/12 (requisitos 10/10, p95 25 ms, 0 defectos altos abiertos, E2E 43/43, cobertura 57 a 72 % bajo la meta de 80 %); referencia a Arquitectura v2.5 |
| Plan de gestión de riesgos | [v1.1](Plan_Gestion_Riesgos_V1_1.docx) (12/12/2026): R13 (ausencia de un integrante) con probabilidad, impacto, prioridad, prevención, quién asume, accesos y aviso al docente; infraestructura en AWS |
| Plan de comunicaciones | [v1.1](Plan_Comunicaciones_V1_1.docx) (12/12/2026): presupuesto con el crédito del Learner Lab, repositorios públicos en GitHub como recurso, secretos en SSM, referencia a Arquitectura v2.5 |
| Modelo de datos (ERD) | pendiente de subir |

Al subir una versión nueva, anota en esta tabla qué cambió respecto de la anterior.
