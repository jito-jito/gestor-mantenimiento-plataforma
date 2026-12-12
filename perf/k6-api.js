// CP-12: carga sobre los endpoints de lectura más usados, en modo demo (identidad por headers).
//   k6 run -e BASE_URL=http://localhost:8080 perf/k6-api.js
// Por defecto 10 usuarios virtuales durante 60 s, con 1 s de pausa por iteración. Estrés: -e VUS=30 -e SLEEP=0.
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = `${__ENV.BASE_URL || 'http://localhost:8080'}/api/v1`;
const headers = {
  'X-Demo-Role': 'ADMIN',
  'X-Demo-User': 'demo-admin',
  'X-Demo-Name': 'Ana%20Rojas',
  'X-Demo-Email': 'ana.rojas@demo.local',
};

export const options = {
  vus: Number(__ENV.VUS || 10),
  duration: __ENV.DURATION || '60s',
  thresholds: {
    // Objetivo del Plan de Pruebas (CP-12): p95 < 2 s y menos de 1 % de errores.
    http_req_failed: ['rate<0.01'],
    'http_req_duration{endpoint:tickets_list}': ['p(95)<2000'],
    'http_req_duration{endpoint:tickets_filter}': ['p(95)<2000'],
    'http_req_duration{endpoint:reports_summary}': ['p(95)<2000'],
    'http_req_duration{endpoint:assets_search}': ['p(95)<2000'],
  },
  summaryTrendStats: ['avg', 'p(50)', 'p(95)', 'max'],
};

const get = (path, endpoint) => {
  const res = http.get(`${BASE}${path}`, { headers, tags: { endpoint } });
  check(res, { [`${endpoint} 200`]: (r) => r.status === 200 });
};

export default function () {
  get('/tickets?limit=20&offset=0', 'tickets_list');
  get('/tickets?status=OPEN&priority=URGENT&limit=20&offset=0', 'tickets_filter');
  get('/reports/summary', 'reports_summary');
  get(`/assets?q=LT-0${Math.floor(Math.random() * 20)}&limit=20&offset=0`, 'assets_search');
  sleep(Number(__ENV.SLEEP ?? 1));
}
