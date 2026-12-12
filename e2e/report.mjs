// Convierte test-results/results.json (reporter JSON de Playwright) en la tabla caso / resultado / fecha
// que pide el plan de pruebas. Uso: npm run report -- <archivo.md>   (por defecto, a la salida estándar)
import { readFileSync, writeFileSync } from 'node:fs';

const results = JSON.parse(readFileSync(new URL('./test-results/results.json', import.meta.url), 'utf8'));
const LABEL = { passed: 'Pasa', failed: 'Falla', timedOut: 'Falla (tiempo)', skipped: 'No automatizado', interrupted: 'Interrumpido' };

const rows = [];
const walk = (suite) => {
  for (const spec of suite.specs ?? []) {
    for (const t of spec.tests) {
      const r = t.results.at(-1);
      const status = t.annotations?.some((a) => a.type === 'fixme') ? 'skipped' : (r?.status ?? 'skipped');
      const error = r?.error?.message?.split('\n').find((l) => l.trim())?.replace(/\u001b\[[0-9;]*m/g, '').trim() ?? '';
      rows.push({ title: spec.title, status, ms: r?.duration ?? 0, start: r?.startTime, error });
    }
  }
  (suite.suites ?? []).forEach(walk);
};
results.suites.forEach(walk);
rows.sort((a, b) => a.title.localeCompare(b.title, 'es', { numeric: true }));

const when = new Date(results.stats.startTime).toLocaleString('es-CL', { timeZone: 'America/Santiago' });
const count = (s) => rows.filter((r) => r.status === s).length;
const lines = [
  `Ejecución del ${when} (America/Santiago), ${rows.length} casos: ${count('passed')} pasan, ${count('failed') + count('timedOut')} fallan, ${count('skipped')} no automatizados.`,
  '',
  '| Caso | Resultado | Duración | Observación |',
  '| --- | --- | --- | --- |',
  ...rows.map(
    (r) => `| ${r.title} | ${LABEL[r.status] ?? r.status} | ${(r.ms / 1000).toFixed(1)} s | ${r.error.replace(/\|/g, '\\|').slice(0, 160)} |`,
  ),
  '',
];
const out = lines.join('\n');
const target = process.argv[2];
if (target) writeFileSync(target, out);
else process.stdout.write(out);
