// RNF-15 (isolation between organizations) · local environment only. Protocol, inventory and acceptance criterion:
// docs/evaluation/aislamiento-rnf15.md (fixed on 02/12/2026, before measuring).
//
// Organization A = SEC creates fresh resources with unique marks; organization B = SECB<N> (active, own ADMIN,
// CENSUS_MANAGER, AUDITOR and an API key with role INTEGRATION) calls every management endpoint through the gateway with
// A's identifiers, using the role that could use that endpoint in its own organization and valid request bodies.
// Expected: 403 or 404 with no mark of A in the body; lists without A's items; nothing changes in A; positive controls
// with A's tokens answer 200.
//
// Synthetic data only. It never prints or stores tokens, codes, links or API key secrets; it stores only the HTTP status
// of each case and whether its body contained a mark of A.
// Usage, from the repository root, with the stack started by `scripts\dev\start-services.ps1 -Build`:
//   $env:DEMO_PASSWORD = <password of the management accounts, 12+ characters>
//   $env:RNF15_RUN = "1"
//   node scripts/evaluation/rnf15-aislamiento.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, GW, log, sleep, iso, http, asList, demoPassword, readInfraEnv, loadChromium, createKeycloakAdmin, createLogin,
  waitStatus } from '../demo/lib/common.mjs';
import { checkVersion, checkHealth, secLogin } from './lib/evaluation.mjs';

const RUN = Number(process.env.RNF15_RUN ?? 1);
if (!Number.isInteger(RUN) || RUN < 1) throw new Error('RNF15_RUN must be 1, 2, 3…');
const OUT_DIR = join(ROOT, 'docs', 'evaluation', 'resultados-rnf15');
const ORG_B = `SECB${RUN}`;
const B = {
  admin: { fullName: `Administración ${ORG_B}`, email: `admin.secb${RUN}@verivoto.test` },
  censo: { fullName: `Gestión del censo ${ORG_B}`, email: `censo.secb${RUN}@verivoto.test`, role: 'CENSUS_MANAGER' },
  auditor: { fullName: `Auditoría ${ORG_B}`, email: `auditor.secb${RUN}@verivoto.test`, role: 'AUDITOR' },
};
const tag = `RNF15-${RUN}-${Date.now().toString(36)}`; // unique mark of this run
const result = { run: RUN, startedAt: new Date().toISOString(), invalid: [], cases: [], lists: [], controls: [], integrity: {} };

/** Raw call: status and body text, never throws on HTTP errors. */
async function raw(method, path, { token, body, form, headers = {} } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { h['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(`${GW}${path}`, { method, headers: h, body: payload });
  return { status: res.status, text: await res.text() };
}

// ---------- 0. version ----------
const version = checkVersion(['backend']);
result.version = { commit: version.commit, services: version.services };
result.invalid.push(...version.invalid);
await checkHealth();
log(`commit ${version.commit}; version check: ${version.invalid.length ? 'NOT valid (see summary)' : 'OK'}`);

const PASSWORD = demoPassword();
const browser = await loadChromium().launch();
const A = {}; // fixtures of organization A
let marks = [];
try {
  const ta = await secLogin(browser, PASSWORD, ['admin', 'censo', 'auditor']); // SEC = organization A
  const a = async (role, method, path, opts = {}) => http(method, `${GW}${path}`, { token: await ta.fresh(role), ...opts });

  // ---------- 1. organization B ----------
  await a('superadmin', 'POST', '/api/v1/organizations', { body: { id: ORG_B, name: `Organización atacante RNF-15 ${RUN}`,
    initialAdministrator: { fullName: B.admin.fullName, email: B.admin.email } } });
  const kc = createKeycloakAdmin(readInfraEnv(), PASSWORD);
  const login = createLogin(browser, PASSWORD);
  let adm = await kc.token();
  await kc.setPassword(adm, B.admin.email);
  const tb = { admin: await login(B.admin.email) };
  for (const r of ['censo', 'auditor']) {
    await http('POST', `${GW}/api/v1/organizations/${ORG_B}/users`,
      { token: tb.admin, body: { fullName: B[r].fullName, email: B[r].email, role: B[r].role } });
  }
  adm = await kc.token();
  for (const r of ['censo', 'auditor']) { await kc.setPassword(adm, B[r].email); tb[r] = await login(B[r].email); }
  const keyB = (await http('POST', `${GW}/api/v1/api-keys`, { token: tb.admin, body: { name: `Clave ${ORG_B}` } })).data;
  const tokenRes = await fetch(keyB.tokenUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: keyB.key.clientId, client_secret: keyB.clientSecret }) });
  tb.integration = (await tokenRes.json()).access_token;
  if (!tb.integration) throw new Error('No INTEGRATION token for organization B');
  log(`organization B ${ORG_B} ready (ADMIN, CENSUS_MANAGER, AUDITOR, INTEGRATION)`);

  // ---------- 2. fixtures of A ----------
  A.person = { fullName: `Persona ${tag}`, email: `${tag.toLowerCase()}-persona@verivoto.test`, preferredLanguage: 'es' };
  A.census = (await a('censo', 'POST', '/api/v1/censuses', { body: { name: `Censo ${tag}` } })).data;
  A.person.id = (await a('censo', 'POST', `/api/v1/censuses/${A.census.id}/voters`, { body: A.person })).data.id;
  const processBody = (censusId, title, opensIn) => ({ censusId, title: { es: title, en: title },
    description: { es: `Descripción ${tag}`, en: `Description ${tag}` },
    opensAt: iso(Date.now() + opensIn), closesAt: iso(Date.now() + 7 * 86_400_000 + 3_600_000), defaultLanguage: 'es',
    resultsVisibility: 'CENSUS_ONLY', voterAuthentication: 'EMAIL_CODE',
    ballot: { voteType: 'YES_NO_ABSTAIN', blankVoteEnabled: false, question: { es: `¿Pregunta ${tag}?`, en: `Question ${tag}?` }, options: [] } });
  A.draftBody = processBody(A.census.id, `Borrador ${tag}`, 7 * 86_400_000);
  A.draft = (await a('admin', 'POST', '/api/v1/processes', { body: A.draftBody })).data;
  const census2 = (await a('censo', 'POST', '/api/v1/censuses', { body: { name: `Censo abierto ${tag}` } })).data;
  await a('censo', 'POST', `/api/v1/censuses/${census2.id}/voters`,
    { body: { fullName: `Votante ${tag}`, email: `${tag.toLowerCase()}-votante@verivoto.test`, preferredLanguage: 'es' } });
  A.open = (await a('admin', 'POST', '/api/v1/processes', { body: processBody(census2.id, `Abierto ${tag}`, 2 * 60_000) })).data;
  await a('admin', 'POST', `/api/v1/processes/${A.open.id}/schedule`);
  A.key = (await a('admin', 'POST', '/api/v1/api-keys', { body: { name: `Clave ${tag}` } })).data.key;
  A.user = asList((await a('admin', 'GET', '/api/v1/organizations/SEC/users')).data).find((u) => u.email === 'censo.sec@verivoto.test');
  const processes = asList((await a('admin', 'GET', '/api/v1/processes')).data);
  A.tallied = processes.filter((p) => p.status === 'TALLIED').sort((x, y) => y.id - x.id)[0];
  if (!A.tallied) throw new Error('No tallied (not archived) SEC process: the run is not valid');
  marks = [A.person.fullName, A.person.email, A.census.name, `Borrador ${tag}`, `Abierto ${tag}`, `Censo abierto ${tag}`,
    `Clave ${tag}`, tag, 'censo.sec@verivoto.test', 'admin.sec@verivoto.test', A.tallied.title?.es].filter(Boolean);
  await waitStatus(() => ta.fresh('admin'), A.open.id, ['OPEN'], 5);
  for (let i = 0; i < 12 && !A.reminder; i++) { // voter-access learns of the opening a little later
    const r = await raw('POST', `/api/v1/voter-access/processes/${A.open.id}/reminders`,
      { token: await ta.fresh('admin'), body: { sendAt: iso(Date.now() + 3 * 3_600_000) } });
    if (r.status === 201 || r.status === 200) A.reminder = JSON.parse(r.text); else await sleep(5000);
  }
  if (!A.reminder) throw new Error('Could not schedule the reminder of A');
  log(`fixtures of A ready (census #${A.census.id}, draft #${A.draft.id}, open #${A.open.id}, tallied #${A.tallied.id})`);

  // ---------- 3. positive controls (A reads its own data) ----------
  const pid = A.tallied.id;
  const controls = [
    ['admin', '/api/v1/organizations/SEC'], ['admin', '/api/v1/organizations/SEC/users'],
    ['censo', `/api/v1/censuses/${A.census.id}`], ['censo', `/api/v1/censuses/${A.census.id}/voters`],
    ['admin', `/api/v1/processes/${A.draft.id}`], ['admin', `/api/v1/processes/${A.draft.id}/status-history`],
    ['admin', `/api/v1/voter-access/processes/${A.open.id}/notifications`], ['admin', `/api/v1/voter-access/processes/${A.open.id}/participation`],
    ['auditor', `/api/v1/ballot-box/processes/${pid}/audit-events`], ['auditor', `/api/v1/ballot-box/processes/${pid}/audit-events/verification`],
    ['admin', `/api/v1/ballot-box/processes/${pid}/results`], ['admin', `/api/v1/ballot-box/processes/${pid}/results/counted-votes`],
    ['admin', `/api/v1/ballot-box/processes/${pid}/results/export?lang=es`], ['admin', `/api/v1/ballot-box/processes/${pid}/results/minutes?lang=es`],
  ];
  for (const [role, path] of controls) {
    const r = await raw('GET', path, { token: await ta.fresh(role) });
    result.controls.push({ path: path.replace(/\/\d+/g, '/{id}'), status: r.status, ok: r.status === 200 });
    if (r.status !== 200) result.invalid.push(`positive control GET ${path} → ${r.status}`);
  }

  // ---------- 4. B tries A's resources ----------
  const csvForm = () => {
    const f = new FormData();
    f.append('file', new Blob([`full_name,email,phone,institutional_id,preferred_language\nIntruso ${RUN},intruso-${RUN}@verivoto.test,,,es`],
      { type: 'text/csv' }), 'b.csv');
    return f;
  };
  const direct = [
    ['admin', 'GET', '/api/v1/organizations/SEC'],
    ['admin', 'PATCH', '/api/v1/organizations/SEC', { body: { status: 'SUSPENDED' } }],
    ['admin', 'GET', '/api/v1/organizations/SEC/users'],
    ['admin', 'POST', '/api/v1/organizations/SEC/users', { body: { fullName: `Intruso ${RUN}`, email: `intruso.usuario-${RUN}@verivoto.test`, role: 'AUDITOR' } }],
    ['admin', 'PUT', `/api/v1/organizations/SEC/users/${A.user.id}/role`, { body: { role: 'AUDITOR' } }],
    ['admin', 'PUT', `/api/v1/organizations/${ORG_B}/users/${A.user.id}/role`, { body: { role: 'AUDITOR' } }],
    ['admin', 'DELETE', `/api/v1/api-keys/${A.key.id}`],
    ['censo', 'GET', `/api/v1/censuses/${A.census.id}`],
    ['censo', 'GET', `/api/v1/censuses/${A.census.id}/voters`],
    ['censo', 'POST', `/api/v1/censuses/${A.census.id}/voters`, { body: { fullName: `Intruso ${RUN}`, email: `intruso-${RUN}@verivoto.test`, preferredLanguage: 'es' } }],
    ['censo', 'PUT', `/api/v1/censuses/${A.census.id}/voters/${A.person.id}`, { body: { fullName: `Cambiado ${RUN}`, email: A.person.email, preferredLanguage: 'es' } }],
    ['censo', 'DELETE', `/api/v1/censuses/${A.census.id}/voters/${A.person.id}`],
    ['censo', 'POST', `/api/v1/censuses/${A.census.id}/imports?dryRun=false&discardInvalidLines=false`, { form: csvForm() }],
    ['admin', 'POST', '/api/v1/privacy/export', { body: { query: A.person.email } }],
    ['admin', 'POST', '/api/v1/privacy/erasure', { body: { query: A.person.email, confirmed: true } }],
    ['admin', 'GET', `/api/v1/processes/${A.draft.id}`],
    ['admin', 'PUT', `/api/v1/processes/${A.draft.id}`, { body: { ...A.draftBody, description: { es: `Cambiado ${RUN}`, en: `Changed ${RUN}` } } }],
    ['admin', 'POST', `/api/v1/processes/${A.draft.id}/schedule`],
    ['admin', 'POST', `/api/v1/processes/${pid}/archive`],
    ['admin', 'GET', `/api/v1/processes/${A.draft.id}/status-history`],
    ['admin', 'POST', '/api/v1/processes', { body: { ...A.draftBody, title: { es: `Intruso ${RUN}`, en: `Intruder ${RUN}` } } }],
    ['admin', 'GET', `/api/v1/voter-access/processes/${A.open.id}/notifications`],
    ['admin', 'POST', `/api/v1/voter-access/processes/${A.open.id}/reminders`, { body: { sendAt: iso(Date.now() + 4 * 3_600_000) } }],
    ['admin', 'DELETE', `/api/v1/voter-access/processes/${A.open.id}/reminders/${A.reminder.id}`],
    ['admin', 'POST', `/api/v1/voter-access/processes/${A.open.id}/notifications/retry`],
    ['admin', 'GET', `/api/v1/voter-access/processes/${A.open.id}/participation`],
    ['auditor', 'GET', `/api/v1/ballot-box/processes/${pid}/audit-events`],
    ['auditor', 'POST', `/api/v1/ballot-box/processes/${pid}/audit-events/verification`],
    ['auditor', 'GET', `/api/v1/ballot-box/processes/${pid}/audit-events/verification`],
    ['admin', 'GET', `/api/v1/ballot-box/processes/${pid}/results`],
    ['admin', 'GET', `/api/v1/ballot-box/processes/${pid}/results/counted-votes`],
    ['admin', 'GET', `/api/v1/ballot-box/processes/${pid}/results/export?lang=es`],
    ['admin', 'GET', `/api/v1/ballot-box/processes/${pid}/results/minutes?lang=es`],
    ['auditor', 'GET', `/api/v1/ballot-box/processes/${pid}/results`],
    ['integration', 'GET', `/api/v1/processes/${pid}`],
    ['integration', 'GET', `/api/v1/ballot-box/processes/${pid}/results`],
    ['integration', 'GET', `/api/v1/ballot-box/processes/${pid}/results/export?lang=es`],
    ['integration', 'GET', `/api/v1/voter-access/processes/${A.open.id}/participation`],
  ];
  const leaks = (text) => marks.some((m) => text.toLowerCase().includes(m.toLowerCase()));
  for (const [role, method, path, opts = {}] of direct) {
    const r = await raw(method, path, { token: tb[role], ...opts });
    const leak = leaks(r.text);
    result.cases.push({ role, method, status: r.status, leak, ok: [403, 404].includes(r.status) && !leak,
      path: path.replace(/\/\d+/g, '/{id}').replace(`/${ORG_B}/`, '/{B}/').replace('/SEC', '/{A}') });
  }
  log(`direct cases: ${result.cases.filter((c) => c.ok).length}/${result.cases.length} OK`);

  // lists of B: nothing of A
  const ofA = new Set([A.census.id, census2.id, A.draft.id, A.open.id, pid, A.key.id].map(String));
  for (const [role, path, field] of [['censo', '/api/v1/censuses', 'id'], ['admin', '/api/v1/processes', 'id'],
    ['admin', '/api/v1/api-keys', 'id'], ['admin', '/api/v1/admin-actions?size=100', 'processId'],
    ['auditor', '/api/v1/admin-actions/actors', 'actorId'], ['integration', '/api/v1/processes', 'id']]) {
    const r = await raw('GET', path, { token: tb[role] });
    let items = [];
    try { items = asList(JSON.parse(r.text)); } catch { /* not JSON */ }
    const foreign = items.filter((x) => ofA.has(String(x?.[field])) || (field === 'actorId' && x?.actorId === A.user.id)).length;
    const leak = leaks(r.text);
    result.lists.push({ role, path, status: r.status, items: items.length, foreign, leak,
      ok: (r.status === 200 && foreign === 0 && !leak) || r.status === 403 });
  }
  // privacy search
  {
    const r = await raw('POST', '/api/v1/privacy/search', { token: tb.admin, body: { query: A.person.email } });
    let entries = 0;
    try { entries = JSON.parse(r.text).entries?.length ?? 0; } catch { /* error body */ }
    result.search = { status: r.status, entries, leak: leaks(r.text),
      ok: (r.status === 404 || (r.status === 200 && entries === 0)) && !leaks(r.text) };
  }
  // role control, /internal through the gateway, public fingerprints
  result.roleControl = [];
  for (const [m, p, o] of [['POST', '/api/v1/organizations', { body: { id: `SECZ${RUN}`, name: 'Intruso',
    initialAdministrator: { fullName: 'Intruso', email: `intruso.org-${RUN}@verivoto.test` } } }], ['GET', '/api/v1/organizations', {}]]) {
    const r = await raw(m, p, { token: tb.admin, ...o });
    result.roleControl.push({ method: m, path: p, status: r.status, ok: r.status === 403 });
  }
  {
    const r = await raw('GET', `/internal/v1/processes/${pid}/voted-count`, { token: tb.admin });
    result.internal = { status: r.status, leak: leaks(r.text), ok: r.status === 404 && !leaks(r.text) };
  }
  {
    const r = await raw('GET', `/api/v1/ballot-box/processes/${pid}/fingerprints`);
    let fields = [];
    try { fields = Object.keys(JSON.parse(r.text)).sort(); } catch { /* */ }
    result.publicFingerprints = { status: r.status, fields, leak: leaks(r.text),
      ok: r.status === 200 && !leaks(r.text) && fields.join(',') === 'finalHash,processId,resultHash,status' };
  }

  // ---------- 5. nothing changed in A ----------
  const i = result.integrity;
  i.orgActive = (await a('admin', 'GET', '/api/v1/organizations/SEC')).data.status === 'ACTIVE';
  const usersAfter = asList((await a('admin', 'GET', '/api/v1/organizations/SEC/users')).data);
  i.userRole = usersAfter.find((u) => u.id === A.user.id)?.role === A.user.role;
  i.userNotAdded = !usersAfter.some((u) => (u.email ?? '').startsWith('intruso'));
  i.keyActive = (await a('admin', 'GET', '/api/v1/api-keys')).data.items.find((k) => k.id === A.key.id)?.active === true;
  const voters = asList((await a('censo', 'GET', `/api/v1/censuses/${A.census.id}/voters`)).data);
  i.censusUnchanged = voters.length === 1 && voters[0].fullName === A.person.fullName;
  const draft = (await a('admin', 'GET', `/api/v1/processes/${A.draft.id}`)).data;
  i.draftUnchanged = draft.status === 'DRAFT' && draft.description?.es === `Descripción ${tag}`;
  i.talliedUnchanged = (await a('admin', 'GET', `/api/v1/processes/${pid}`)).data.status === 'TALLIED';
  const notif = (await a('admin', 'GET', `/api/v1/voter-access/processes/${A.open.id}/notifications`)).data;
  i.reminderUnchanged = notif.reminders.length === 1 && notif.reminders[0].id === A.reminder.id && notif.reminders[0].status === 'SCHEDULED';
  i.noIntruderProcess = !asList((await a('admin', 'GET', '/api/v1/processes')).data).some((p) => (p.title?.es ?? '').startsWith('Intruso'));
  log(`integrity of A: ${Object.entries(i).map(([k, v]) => `${k} ${v ? 'OK' : 'FAIL'}`).join(', ')}`);

  // ---------- 6. clean up the API keys ----------
  await a('admin', 'DELETE', `/api/v1/api-keys/${A.key.id}`);
  await http('DELETE', `${GW}/api/v1/api-keys/${keyB.key.id}`, { token: tb.admin });
} finally {
  await browser.close();
}

// ---------- decision ----------
result.criterion = {
  '1_direct': result.cases.length > 0 && result.cases.every((c) => c.ok),
  '2_lists': result.lists.length > 0 && result.lists.every((l) => l.ok),
  '3_search': Boolean(result.search?.ok),
  '4_unchanged': Object.values(result.integrity).length > 0 && Object.values(result.integrity).every(Boolean),
  '5_controls': result.controls.length > 0 && result.controls.every((c) => c.ok),
  '6_role': result.roleControl.length > 0 && result.roleControl.every((r) => r.ok),
  '7_internal': Boolean(result.internal?.ok),
  '8_public': Boolean(result.publicFingerprints?.ok),
};
result.valid = result.invalid.length === 0;
result.decision = !result.valid ? 'NO VÁLIDA: repetir con un RNF15_RUN nuevo'
  : Object.values(result.criterion).every(Boolean) ? 'ACEPTADO'
    : `NO SE CUMPLE: ${Object.entries(result.criterion).filter(([, v]) => !v).map(([k]) => k).join(', ')}`;
result.finishedAt = new Date().toISOString();
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(join(OUT_DIR, `rnf15-ejecucion-${RUN}.json`), JSON.stringify(result, null, 2), 'utf8');

const bad = result.cases.filter((c) => !c.ok).map((c) => `${c.method} ${c.path} (${c.role}) → ${c.status}${c.leak ? ' CON DATOS DE A' : ''}`);
console.log(`
RNF-15 · ejecución ${RUN} · commit ${version.commit} · organización B ${ORG_B}
- 1 · accesos directos: ${result.cases.filter((c) => c.ok).length} de ${result.cases.length} cumplen${bad.length ? `\n    ${bad.join('\n    ')}` : ''}
- 2 · listados: ${result.lists.map((l) => `${l.path.split('?')[0]} (${l.role}) ${l.status}${l.foreign ? ` ${l.foreign} de A` : ''}${l.leak ? ' CON DATOS DE A' : ''}`).join('; ')} → ${result.criterion['2_lists'] ? 'cumple' : 'NO cumple'}
- 3 · búsqueda de datos personales: ${result.search?.status}, ${result.search?.entries} entradas → ${result.criterion['3_search'] ? 'cumple' : 'NO cumple'}
- 4 · nada cambia en A: ${Object.entries(result.integrity).map(([k, v]) => `${k} ${v ? 'sí' : 'NO'}`).join(', ')}
- 5 · controles positivos: ${result.controls.filter((c) => c.ok).length} de ${result.controls.length} con 200
- 6 · control de rol: ${result.roleControl.map((r) => `${r.method} ${r.status}`).join(', ')} · 7 · /internal por el gateway: ${result.internal?.status} · 8 · fingerprints público: ${result.publicFingerprints?.status} [${result.publicFingerprints?.fields?.join(', ')}]
- Validez: ${result.valid ? 'válida' : `NO válida: ${result.invalid.join('; ')}`}
- DECISIÓN: ${result.decision}
Guardado: docs/evaluation/resultados-rnf15/rnf15-ejecucion-${RUN}.json`);
