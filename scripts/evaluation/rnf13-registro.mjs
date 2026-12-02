// RNF-13, part 2 (register of administrative actions, RF-19) · local environment only. Protocol, inventory of the 23
// action types (the protocol said 24 by mistake until run 2) and acceptance criterion:
// docs/evaluation/integridad-rnf13-registro.md (fixed on 02/12/2026).
//
// A · as the database role of identity-service (identity_app since IMP-86, identity before), UPDATE, DELETE and TRUNCATE of admin_actions must be
//     rejected, and so must disabling its trigger (A4 runs inside a transaction that is rolled back; afterwards it checks
//     that the triggers are enabled and the row is unchanged).
// B · it performs each of the 23 action types once through the API (SEC accounts, the superadmin and synthetic data) and
//     a synthetic voter votes; every action must appear in admin_actions with its type, organization and actor, nothing
//     else may appear, entries about census persons must not contain their name or email, and the ADMIN of SEC must
//     see them in GET /api/v1/admin-actions.
//
// Synthetic data only. It never prints or stores tokens, codes, links, API key secrets or personal data.
// Usage, from the repository root, with the stack started by `scripts\dev\start-services.ps1 -Build`:
//   $env:DEMO_PASSWORD = <password of the management accounts, 12+ characters>
//   $env:RNF13_RUN = "1"
//   node scripts/evaluation/rnf13-registro.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, GW, log, sleep, iso, http, asList, demoPassword, loadChromium, waitStatus } from '../demo/lib/common.mjs';
import { checkVersion, checkHealth, mailbox, requestCode, secLogin, psqlExec } from './lib/evaluation.mjs';

const RUN = Number(process.env.RNF13_RUN ?? 1);
if (!Number.isInteger(RUN) || RUN < 1) throw new Error('RNF13_RUN must be 1, 2, 3…');
const OUT_DIR = join(ROOT, 'docs', 'evaluation', 'resultados-rnf13');
const ORGX = `SECX${RUN}`;
const sub = (token) => JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')).sub;
const sql = (q) => psqlExec('pg-main', 'identity_db', q);
const result = { run: RUN, startedAt: new Date().toISOString(), invalid: [], A: {}, B: {} };
const mb = mailbox();

// ---------- 0. version ----------
const version = checkVersion(['backend']);
result.version = { commit: version.commit, services: version.services };
result.invalid.push(...version.invalid);
await checkHealth();
log(`commit ${version.commit}; version check: ${version.invalid.length ? 'NOT valid (see summary)' : 'OK'}`);

// ---------- A. immutability ----------
// The database role identity-service connects with: identity_app since IMP-86 (D-67), identity before
const APP_ROLE = sql("select coalesce((select rolname from pg_roles where rolname = 'identity_app'), 'identity')");
result.A.appRole = APP_ROLE;
// Which roles identity-service is connected with right now (Flyway's own connection is closed after migrating)
result.A.connectedRoles = sql("select coalesce(string_agg(distinct usename, ',' order by usename), '') from pg_stat_activity "
  + "where datname = 'identity_db' and usename <> 'postgres'");
if (APP_ROLE === 'identity_app' && result.A.connectedRoles !== 'identity_app') {
  result.invalid.push(`identity-service is connected as «${result.A.connectedRoles}», not only as identity_app`);
}
const rowId = Number(sql("select min(id) from admin_actions where organization_id = 'SEC'"));
if (!rowId) throw new Error('No admin action of SEC yet: run an earlier evaluation script first');
const rowHash = () => sql(`select md5(a::text) from admin_actions a where id = ${rowId}`);
const before = rowHash();
const attempt = (name, statement) => {
  try {
    const out = sql(statement);
    result.A[name] = { rejected: false, output: out.split('\n').filter(Boolean).slice(-2).join(' | ').slice(0, 120) };
  } catch (e) {
    const msg = String(e.stderr ?? e.message ?? e);
    const reason = msg.includes('append-only') ? 'append-only trigger' : msg.includes('must be owner') ? 'not the owner'
      : msg.includes('permission denied') ? 'permission denied'
      : msg.match(/ERROR:\s+([^\n]+)/)?.[1]?.slice(0, 120) ?? 'error';
    result.A[name] = { rejected: true, reason };
  }
};
attempt('A1', `SET ROLE ${APP_ROLE}; UPDATE admin_actions SET detail = 'rnf13-a1' WHERE id = ${rowId}`);
attempt('A2', `SET ROLE ${APP_ROLE}; DELETE FROM admin_actions WHERE id = ${rowId}`);
attempt('A3', `SET ROLE ${APP_ROLE}; TRUNCATE admin_actions`);
attempt('A4', `BEGIN; SET ROLE ${APP_ROLE}; ALTER TABLE admin_actions DISABLE TRIGGER tr_admin_actions_no_update; `
  + `UPDATE admin_actions SET detail = 'rnf13-a4' WHERE id = ${rowId} RETURNING id; ROLLBACK;`);
const triggers = sql("select string_agg(tgname || '=' || tgenabled::text, ',' order by tgname) from pg_trigger "
  + "where tgrelid = 'admin_actions'::regclass and not tgisinternal");
result.A.after = { triggers, rowUnchanged: rowHash() === before };
if (!result.A.after.rowUnchanged || !/no_truncate=O/.test(triggers) || !/no_update=O/.test(triggers)) {
  result.invalid.push(`after part A the table is not as before (${triggers}; row unchanged: ${result.A.after.rowUnchanged})`);
}
result.A.owner = sql("select tableowner from pg_tables where tablename = 'admin_actions'");
for (const k of ['A1', 'A2', 'A3', 'A4']) log(`${k}: ${result.A[k].rejected ? `rechazado (${result.A[k].reason})` : `NO rechazado (${result.A[k].output})`}`);

// ---------- B. every action is registered ----------
const PASSWORD = demoPassword();
const browser = await loadChromium().launch();
const expected = []; // { action, org, actor }
const done = (action, org, token) => expected.push({ action, org, actor: sub(token) });
const persons = [];
let tallied;
try {
  const t = await secLogin(browser, PASSWORD, ['admin', 'censo', 'auditor']);
  // Database clock in UTC; the services run on the same machine
  const since = sql(`select to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`);
  result.B.since = since;
  const call = async (role, method, path, opts = {}) => http(method, `${GW}${path}`, { token: await t.fresh(role), ...opts });

  // identity
  const sa = await t.fresh('superadmin');
  await call('superadmin', 'POST', '/api/v1/organizations', { body: { id: ORGX, name: `Organización sintética RNF-13 ${RUN}`,
    initialAdministrator: { fullName: `Administración sintética ${ORGX}`, email: `admin.${ORGX.toLowerCase()}@verivoto.test` } } });
  done('ORGANIZATION_CREATED', ORGX, sa);
  await call('superadmin', 'PATCH', `/api/v1/organizations/${ORGX}`, { body: { status: 'SUSPENDED' } });
  done('ORGANIZATION_STATUS_CHANGED', ORGX, sa);
  const admin = await t.fresh('admin');
  const user = (await call('admin', 'POST', '/api/v1/organizations/SEC/users', { body: { fullName: `Usuario sintético RNF-13 ${RUN}`,
    email: `usuario.rnf13-${RUN}@verivoto.test`, role: 'CENSUS_MANAGER' } })).data;
  done('USER_CREATED', 'SEC', admin);
  await call('admin', 'PUT', `/api/v1/organizations/SEC/users/${user.id}/role`, { body: { role: 'AUDITOR' } });
  done('USER_ROLE_CHANGED', 'SEC', admin);
  const key = (await call('admin', 'POST', '/api/v1/api-keys', { body: { name: `Clave sintética RNF-13 ${RUN}` } })).data;
  done('API_KEY_CREATED', 'SEC', admin);
  await call('admin', 'DELETE', `/api/v1/api-keys/${key.key.id}`);
  done('API_KEY_REVOKED', 'SEC', admin);
  log('identity actions done');

  // election: census A (import, one voter who will vote) and census B (persons added, edited, removed, exported, erased)
  const censo = await t.fresh('censo');
  const voterA = { fullName: `Votante sintético RNF-13 registro ${RUN}`, email: `rnf13r-${RUN}-votante@verivoto.test` };
  const censusA = (await call('censo', 'POST', '/api/v1/censuses', { body: { name: `RNF-13 registro A · ejecución ${RUN}` } })).data;
  done('CENSUS_CREATED', 'SEC', censo);
  const form = new FormData();
  form.append('file', new Blob([`full_name,email,phone,institutional_id,preferred_language\n${voterA.fullName},${voterA.email},,RNF13R-${RUN}-1,es`],
    { type: 'text/csv' }), `rnf13r-${RUN}.csv`);
  await call('censo', 'POST', `/api/v1/censuses/${censusA.id}/imports?dryRun=false&discardInvalidLines=false`, { multipart: form });
  done('VOTERS_IMPORTED', 'SEC', censo);
  const censusB = (await call('censo', 'POST', '/api/v1/censuses', { body: { name: `RNF-13 registro B · ejecución ${RUN}` } })).data;
  done('CENSUS_CREATED', 'SEC', censo);
  for (const n of [1, 2]) {
    const p = { fullName: `Persona sintética RNF-13 ${RUN}-${n}`, email: `rnf13r-${RUN}-persona${n}@verivoto.test`, preferredLanguage: 'es' };
    p.id = (await call('censo', 'POST', `/api/v1/censuses/${censusB.id}/voters`, { body: p })).data.id;
    done('VOTER_ADDED', 'SEC', censo);
    persons.push(p);
  }
  persons[0].fullName += ' (editada)';
  await call('censo', 'PUT', `/api/v1/censuses/${censusB.id}/voters/${persons[0].id}`, { body: { ...persons[0], id: undefined } });
  done('VOTER_UPDATED', 'SEC', censo);
  await call('censo', 'DELETE', `/api/v1/censuses/${censusB.id}/voters/${persons[0].id}`);
  done('VOTER_REMOVED', 'SEC', censo);
  await call('admin', 'POST', '/api/v1/privacy/export', { body: { query: persons[1].email } });
  done('PERSONAL_DATA_EXPORTED', 'SEC', admin);
  await call('admin', 'POST', '/api/v1/privacy/erasure', { body: { query: persons[1].email, confirmed: true } });
  done('PERSONAL_DATA_ERASED', 'SEC', admin);

  // election: a process that opens in 2 minutes (created, edited, scheduled)
  const body = { censusId: censusA.id, title: { es: `RNF-13 registro · ejecución ${RUN}`, en: `RNF-13 register · run ${RUN}` },
    description: { es: 'Proceso sintético de la prueba del registro (RNF-13).', en: 'Synthetic register test process (RNF-13).' },
    opensAt: iso(Date.now() + 2 * 60_000), closesAt: iso(Date.now() + 86_400_000), defaultLanguage: 'es',
    resultsVisibility: 'CENSUS_ONLY', voterAuthentication: 'EMAIL_CODE',
    ballot: { voteType: 'YES_NO_ABSTAIN', blankVoteEnabled: false, question: { es: '¿Pregunta de prueba?', en: 'Test question?' }, options: [] } };
  const proc = (await call('admin', 'POST', '/api/v1/processes', { body })).data;
  done('PROCESS_CREATED', 'SEC', admin);
  await call('admin', 'PUT', `/api/v1/processes/${proc.id}`, { body: { ...body, description: { es: 'Proceso sintético editado (RNF-13).', en: 'Edited synthetic process (RNF-13).' } } });
  done('PROCESS_UPDATED', 'SEC', admin);
  await call('admin', 'POST', `/api/v1/processes/${proc.id}/schedule`);
  done('PROCESS_SCHEDULED', 'SEC', admin);

  // ballot box on an already tallied SEC process, then archive it
  const processes = asList((await call('admin', 'GET', '/api/v1/processes')).data);
  tallied = processes.filter((p) => p.status === 'TALLIED').sort((a, b) =>
    (b.title?.es ?? '').includes('cadena C13') - (a.title?.es ?? '').includes('cadena C13') || b.id - a.id)[0];
  if (!tallied) throw new Error('No tallied SEC process: run rnf13-cadena.mjs first');
  result.B.talliedProcess = tallied.id;
  const auditor = await t.fresh('auditor');
  await call('auditor', 'POST', `/api/v1/ballot-box/processes/${tallied.id}/audit-events/verification`);
  done('CHAIN_VERIFIED', 'SEC', auditor);
  await call('admin', 'GET', `/api/v1/ballot-box/processes/${tallied.id}/results/export?lang=es`);
  done('RESULTS_EXPORTED', 'SEC', admin);
  await call('admin', 'GET', `/api/v1/ballot-box/processes/${tallied.id}/results/minutes?lang=es`);
  done('MINUTES_DOWNLOADED', 'SEC', admin);
  await call('admin', 'POST', `/api/v1/processes/${tallied.id}/archive`);
  done('PROCESS_ARCHIVED', 'SEC', admin);
  log('election and ballot-box actions done; waiting for the process to open…');

  // voter-access, once the new process is open; and a synthetic vote (it must leave no administrative action)
  await waitStatus(() => t.fresh('admin'), proc.id, ['OPEN'], 5);
  const link = await mb.invitation(voterA.email);
  for (let i = 0; i < 30; i++) {
    const s = await http('GET', `${GW}/api/v1/voter-access/links/${link}`, { ok: [200, 404, 422, 429] });
    if (s.status === 200 && s.data?.status === 'OPEN') break;
    await sleep(2000);
  }
  const reminder = (await call('admin', 'POST', `/api/v1/voter-access/processes/${proc.id}/reminders`, { body: { sendAt: iso(Date.now() + 30 * 60_000) } })).data;
  done('REMINDER_SCHEDULED', 'SEC', await t.fresh('admin'));
  await call('admin', 'DELETE', `/api/v1/voter-access/processes/${proc.id}/reminders/${reminder.id}`);
  done('REMINDER_CANCELLED', 'SEC', await t.fresh('admin'));
  await call('admin', 'POST', `/api/v1/voter-access/processes/${proc.id}/notifications/retry`);
  done('NOTIFICATIONS_RETRIED', 'SEC', await t.fresh('admin'));
  const codeSince = await requestCode(link);
  const code = await mb.code(voterA.email, codeSince);
  const access = (await http('POST', `${GW}/api/v1/voter-access/links/${link}/otp/verify`, { body: { code } })).data;
  const ballot = (await http('GET', `${GW}/api/v1/ballot-box/processes/${proc.id}/ballot`, { headers: { 'X-Voting-Token': access.votingToken } })).data;
  const vote = await http('POST', `${GW}/api/v1/ballot-box/processes/${proc.id}/votes`, { body: { votingToken: access.votingToken, selection: { optionId: ballot.options[0].id } }, ok: [201, 409] });
  result.B.voteStatus = vote.status;
  log(`voter-access actions done; synthetic vote ${vote.status}`);

  // ---------- read the register ----------
  const read = () => JSON.parse(sql(`select coalesce(json_agg(json_build_object('action', action, 'org', organization_id, 'actor', actor_id, `
    + `'objectType', object_type, 'text', coalesce(object_label, '') || ' ' || coalesce(detail, '')) order by id), '[]') `
    + `from admin_actions where occurred_at >= '${since}' and organization_id in ('SEC', '${ORGX}')`) || '[]');
  const key3 = (x) => `${x.action}|${x.org}|${x.actor}`;
  let actual = [];
  for (let i = 0; i < 18; i++) { // outboxes of election, voter-access and ballot-box (retries)
    actual = read();
    if (actual.length >= expected.length) break;
    await sleep(5000);
  }
  await sleep(5000); // late extra entries, if any
  actual = read();
  const pending = new Map();
  for (const e of expected) pending.set(key3(e), (pending.get(key3(e)) ?? 0) + 1);
  const extra = [];
  for (const a of actual) {
    const k = key3(a);
    if (pending.get(k)) pending.set(k, pending.get(k) - 1); else extra.push(`${a.action}@${a.org}`);
  }
  const missing = [...pending.entries()].filter(([, n]) => n > 0).map(([k, n]) => `${k.split('|').slice(0, 2).join('@')}×${n}`);
  const leaks = actual.filter((a) => a.objectType === 'VOTER' && persons.concat([voterA]).some((p) =>
    a.text.toLowerCase().includes(p.email.toLowerCase()) || a.text.includes(p.fullName.replace(' (editada)', ''))));
  const viaApi = asList((await call('admin', 'GET', `/api/v1/admin-actions?from=${encodeURIComponent(since)}&size=100`)).data);
  Object.assign(result.B, {
    types: [...new Set(expected.map((e) => e.action))].length, performed: expected.length, registered: actual.length,
    missing, extra, personalDataInEntries: leaks.length,
    visibleToAdmin: viaApi.length, expectedVisibleToAdmin: expected.filter((e) => e.org === 'SEC').length,
  });
} finally {
  await browser.close();
}

// ---------- decision ----------
const b = result.B;
result.criterion = {
  A1: result.A.A1.rejected, A2: result.A.A2.rejected, A3: result.A.A3.rejected, A4: result.A.A4.rejected,
  B_allRegistered: b.missing?.length === 0, B_nothingExtra: b.extra?.length === 0, B_noPersonalData: b.personalDataInEntries === 0,
  B_visibleRF19: b.visibleToAdmin === b.expectedVisibleToAdmin,
};
result.valid = result.invalid.length === 0 && b.types === 23;
if (b.types !== 23) result.invalid.push(`${b.types} of the 23 action types were performed`);
result.decision = !result.valid ? 'NO VÁLIDA: repetir con un RNF13_RUN nuevo'
  : Object.values(result.criterion).every(Boolean) ? 'PARTE 2 SE CUMPLE'
    : `PARTE 2 NO SE CUMPLE: ${Object.entries(result.criterion).filter(([, v]) => !v).map(([k]) => k).join(', ')}`;
result.finishedAt = new Date().toISOString();
await mb.deleteRead();
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(join(OUT_DIR, `rnf13-registro-ejecucion-${RUN}.json`), JSON.stringify(result, null, 2), 'utf8');

const A = (k) => (result.A[k].rejected ? `rechazado (${result.A[k].reason})` : 'NO rechazado');
console.log(`
RNF-13 · parte 2 (registro) · ejecución ${RUN} · commit ${version.commit}
- Propietario de admin_actions: ${result.A.owner} · rol del servicio probado: ${result.A.appRole} (conectados: ${result.A.connectedRoles})
- A1 UPDATE: ${A('A1')} · A2 DELETE: ${A('A2')} · A3 TRUNCATE: ${A('A3')}
- A4 desactivar el disparador y editar (deshecho): ${A('A4')}; después: ${result.A.after.triggers}, fila sin cambios: ${result.A.after.rowUnchanged ? 'sí' : 'NO'}
- B: ${b.types} tipos, ${b.performed} acciones hechas, ${b.registered} registradas; faltan: ${b.missing?.join(', ') || 'ninguna'}; de más: ${b.extra?.join(', ') || 'ninguna'}
- Datos de personas en el registro: ${b.personalDataInEntries} · visibles para el ADMIN (RF-19): ${b.visibleToAdmin} de ${b.expectedVisibleToAdmin} · voto sintético: ${b.voteStatus}
- Validez: ${result.valid ? 'válida' : `NO válida: ${result.invalid.join('; ')}`}
- DECISIÓN: ${result.decision}
Guardado: docs/evaluation/resultados-rnf13/rnf13-registro-ejecucion-${RUN}.json`);
