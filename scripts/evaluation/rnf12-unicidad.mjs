// RNF-12 (uniqueness) · local environment only. Protocol, acceptance criterion and conditions:
// docs/evaluation/unicidad-rnf12.md (fixed on 01/12/2026, before measuring).
//
// End to end through the gateway, with the normal configuration (per-IP limit on), it checks that simultaneous
// submissions of the same voter leave exactly one COUNTABLE vote in the ballot box:
//   A · 20 simultaneous POST /votes with the same voting token (options A, B and blank, alternating);
//   B · the same voter enters twice (two codes, two tokens) and 10 submissions per token are sent at once, interleaved;
//   C · after voting, the voter asks for access again (no new token expected) and the used token is sent once more.
// Five repetitions, one new voter for A and another for B in each. Then it counts, for the whole process: COUNTABLE
// votes and VALID receipts (pg-ballot), VOTE_RECEIVED events and chain verification (AUDITOR), participation (ADMIN)
// and CONSUMED tokens (pg-main). Database counts are aggregates by status only.
//
// Vote secrecy: it never prints or stores tokens, codes, links, receipts or which option a voter sent. Synthetic data
// only (organization SEC, rnf12-N-…@verivoto.test). It deletes from Mailpit only the messages it read, by id.
//
// Usage, from the repository root, with the stack started by `scripts\dev\start-services.ps1 -Build` (no -NoRateLimit):
//   $env:DEMO_PASSWORD = <password of the management accounts, 12+ characters>
//   $env:RNF12_RUN = "1"      # a new number for every run: each run needs a new process
//   node scripts/evaluation/rnf12-unicidad.mjs
// Options: RNF12_REPS (default 5), RNF12_BURST (default 20).

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ROOT, GW, MAILPIT, log, sleep, iso, http, demoPassword, readInfraEnv, loadChromium, createKeycloakAdmin, createLogin,
  ensureOrganization, ensureCensus, ensureScheduledProcess, waitStatus, mails, mailText, sixDigits,
} from '../demo/lib/common.mjs';

const RUN = Number(process.env.RNF12_RUN ?? 1);
const REPS = Math.max(1, Number(process.env.RNF12_REPS ?? 5));
const BURST = Math.max(2, Number(process.env.RNF12_BURST ?? 20));
if (!Number.isInteger(RUN) || RUN < 1) throw new Error('RNF12_RUN must be 1, 2, 3…');
const OPEN_MINUTES = 2;
const RESEND_WAIT_MS = 62_000; // D-31: a new code after 60 s
const INVALID = [404, 410, 422]; // wrong preparation, not a uniqueness result (protocol)

const ORG = { id: 'SEC', name: 'Organización de pruebas de seguridad' };
const MANAGERS = {
  admin: { fullName: 'Administración de pruebas SEC', email: 'admin.sec@verivoto.test', role: 'ADMIN' },
  censo: { fullName: 'Gestión del censo SEC', email: 'censo.sec@verivoto.test', role: 'CENSUS_MANAGER' },
  auditor: { fullName: 'Auditoría SEC', email: 'auditor.sec@verivoto.test', role: 'AUDITOR' },
};
const SERVICES = { 'identity-service': 8081, 'election-service': 8082, 'voter-access-service': 8083,
  'ballot-box-service': 8084, 'api-gateway': 8000 };
const pad = (n) => String(n).padStart(2, '0');
const voters = Array.from({ length: 2 * REPS }, (_, i) => ({
  fullName: `Votante sintético RNF-12 ${RUN}-${pad(i + 1)}`, email: `rnf12-${RUN}-${pad(i + 1)}@verivoto.test`,
}));
const TITLE = { es: `RNF-12 unicidad · ejecución ${RUN}`, en: `RNF-12 uniqueness · run ${RUN}` };
const result = { run: RUN, startedAt: new Date().toISOString(), reps: REPS, burst: BURST, invalid: [], problems: [] };

// ---------- condition 1 and 2: which version answers ----------
// Fixed on 01/12/2026 after run 1 (both checks gave false alarms, the measurement itself was not affected):
//   - start time: Windows keeps the creation time of a log file that is overwritten, so it is read from the first
//     timestamp written in the log, not from the file;
//   - staleness: Maven does not rebuild a jar that is up to date, and a commit made after building is normal, so the
//     jar is compared with its sources (src/main and the poms), not with the time of the last commit.
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
function newestFile(paths) {
  let newest = 0;
  const walk = (p) => {
    if (!existsSync(p)) return;
    const st = statSync(p);
    if (st.isDirectory()) { for (const e of readdirSync(p)) walk(join(p, e)); } else newest = Math.max(newest, st.mtimeMs);
  };
  paths.forEach(walk);
  return newest;
}
function logStart(file) { // first line of a Spring Boot log: 2026-12-01T10:29:40.820+01:00  INFO …
  const head = readFileSync(file, 'utf8').slice(0, 4000);
  const m = head.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[+-]\d{2}:\d{2}|Z))/m);
  return m ? Date.parse(m[1]) : NaN;
}
function checkVersion() {
  const commit = git('rev-parse', '--short', 'HEAD');
  const dirty = git('status', '--porcelain', '--', 'backend').split('\n').filter(Boolean).length;
  const services = {};
  for (const name of Object.keys(SERVICES)) {
    const dir = join(ROOT, 'backend', 'services', name);
    const jar = join(dir, 'target', `${name}-0.0.1-SNAPSHOT.jar`);
    const out = join(ROOT, '.local', 'logs', `${name}.out.log`);
    if (!existsSync(jar) || !existsSync(out)) { services[name] = { ok: false, why: 'jar or log missing' }; continue; }
    const jarTime = statSync(jar).mtimeMs;
    const sourcesTime = newestFile([join(dir, 'src', 'main'), join(dir, 'pom.xml'), join(ROOT, 'backend', 'pom.xml')]);
    const startTime = logStart(out);
    const why = [];
    if (sourcesTime > jarTime) why.push('a source file is newer than the jar (start with -Build)');
    if (Number.isNaN(startTime)) why.push('start time not found in the log');
    else if (startTime + 1000 < jarTime) why.push('service started before its jar was built (old process?)');
    services[name] = { ok: why.length === 0, jarBuilt: new Date(jarTime).toISOString(),
      newestSource: new Date(sourcesTime).toISOString(),
      started: Number.isNaN(startTime) ? null : new Date(startTime).toISOString(), why: why.join('; ') };
  }
  return { commit, uncommittedBackendFiles: dirty, services };
}
async function checkHealth() {
  for (const [name, port] of Object.entries(SERVICES)) {
    const { data } = await http('GET', `http://localhost:${port}/actuator/health`, { ok: [200, 503] });
    if (data?.status !== 'UP') throw new Error(`${name} is not UP`);
  }
}

// ---------- helpers ----------
async function pool(items, limit, work) {
  const out = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await work(items[i], i); }
  }));
  return out;
}
const readMails = [];
async function waitFor(to, since, pick, label) {
  for (let i = 0; i < 90; i++) {
    for (const m of await mails(to, since)) {
      const value = pick(await mailText(m.ID));
      if (value) { readMails.push(m.ID); return value; }
    }
    await sleep(2000);
  }
  throw new Error(`Mail not received (${label}) for one synthetic voter`);
}
async function deleteReadMails() {
  for (let i = 0; i < readMails.length; i += 200) {
    const batch = readMails.slice(i, i + 200);
    if (batch.length) await http('DELETE', `${MAILPIT}/api/v1/messages`, { body: { IDs: batch } }); // never empty: empty = all
  }
}
/** Asks for a code (waits while the resend time has not passed) and verifies it; returns the access answer. */
async function enter(voter, link) {
  let since;
  for (let i = 0; ; i++) {
    since = Date.now();
    const res = await http('POST', `${GW}/api/v1/voter-access/links/${link}/otp`, { ok: [200, 202, 409, 422, 429] });
    if (res.status === 200 || res.status === 202) break;
    if (i >= 8) throw new Error(`Code request refused (${res.status}) for one synthetic voter`);
    await sleep(15_000);
  }
  const code = await waitFor(voter.email, since, (t) => (!t.includes('/votar/') && sixDigits(t)) || null, 'code');
  const { data } = await http('POST', `${GW}/api/v1/voter-access/links/${link}/otp/verify`, { body: { code } });
  return data;
}
/** Sends all submissions at once; returns the list of { token: label, status, ms }. */
async function burst(processId, submissions) {
  const started = submissions.map(({ token, selection, label }) => async () => {
    const t0 = performance.now();
    let status = 0;
    try {
      const res = await fetch(`${GW}/api/v1/ballot-box/processes/${processId}/votes`, { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ votingToken: token, selection }) });
      status = res.status; await res.text();
    } catch { status = 0; }
    return { token: label, status, ms: Math.round(performance.now() - t0) };
  });
  return Promise.all(started.map((f) => f()));
}
const tally = (list) => list.reduce((acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {});
function psql(service, db, sql) {
  const out = execFileSync('docker', ['compose', '-f', 'infra/compose.yaml', '--env-file', 'infra/.env', 'exec', '-T',
    service, 'psql', '-U', 'postgres', '-d', db, '-tA', '-F', ',', '-c', sql], { cwd: ROOT, encoding: 'utf8' });
  return Object.fromEntries(out.trim().split(/\r?\n/).filter(Boolean).map((l) => { const [k, v] = l.split(','); return [k, Number(v)]; }));
}

// ---------- 0. version ----------
result.version = checkVersion();
for (const [name, s] of Object.entries(result.version.services)) if (!s.ok) result.invalid.push(`${name}: ${s.why}`);
if (result.version.uncommittedBackendFiles) result.invalid.push(`${result.version.uncommittedBackendFiles} uncommitted files in backend/: the commit does not identify the version`);
await checkHealth();
log(`commit ${result.version.commit}; version check: ${result.invalid.length ? 'NOT valid (see summary)' : 'OK'}`);

// ---------- 1. organization, census, process ----------
const PASSWORD = demoPassword();
const kc = createKeycloakAdmin(readInfraEnv(), PASSWORD);
const safeSetPassword = async (adm, username) => {
  try { await kc.setPassword(adm, username); } catch (e) {
    if (e.status !== 400 || !String(e).includes('invalidPasswordHistory')) throw e;
    log(`password reset skipped (password history): ${username}`);
  }
};
let browser; let admin; let auditor; let processId; let options;
try {
  browser = await loadChromium().launch();
  const login = createLogin(browser, PASSWORD);
  const adm = await kc.token();
  await kc.ensureIdentityViewRealm(adm);
  const superadminEmail = (await kc.user(adm, 'superadmin')).email;
  await safeSetPassword(adm, 'superadmin');
  const superadmin = await login('superadmin', superadminEmail);
  await ensureOrganization(superadmin, { ...ORG, managers: MANAGERS });
  for (const m of Object.values(MANAGERS)) await safeSetPassword(adm, m.email);
  const censo = await login(MANAGERS.censo.email);
  const census = await ensureCensus(censo, TITLE.es);
  if (!census.frozen) {
    const csv = ['full_name,email,phone,institutional_id,preferred_language',
      ...voters.map((v, i) => `${v.fullName},${v.email},,RNF12-${RUN}-${pad(i + 1)},es`)].join('\n');
    const form = new FormData();
    form.append('file', new Blob([csv], { type: 'text/csv' }), `rnf12-${RUN}.csv`);
    await http('POST', `${GW}/api/v1/censuses/${census.id}/imports?dryRun=false&discardInvalidLines=false`, { token: censo, multipart: form });
  }
  admin = await login(MANAGERS.admin.email);
  auditor = await login(MANAGERS.auditor.email);
  const proc = await ensureScheduledProcess(admin, {
    censusId: census.id, title: TITLE, description: { es: 'Proceso sintético de la prueba de unicidad (RNF-12).', en: 'Synthetic uniqueness test process (RNF-12).' },
    opensAt: iso(Date.now() + OPEN_MINUTES * 60_000), closesAt: iso(Date.now() + 86_400_000), defaultLanguage: 'es',
    resultsVisibility: 'CENSUS_ONLY', voterAuthentication: 'EMAIL_CODE',
    ballot: { voteType: 'SINGLE_CHOICE', blankVoteEnabled: true, question: { es: '¿Opción de prueba?', en: 'Test option?' },
      options: [{ position: 1, text: { es: 'Opción A', en: 'Option A' } }, { position: 2, text: { es: 'Opción B', en: 'Option B' } }] },
  });
  if (!['DRAFT', 'SCHEDULED'].includes(proc.status)) throw new Error(`Process «${TITLE.es}» already exists (${proc.status}); use a new RNF12_RUN`);
  processId = proc.id;
  result.processId = processId;
  const opened = await waitStatus(admin, processId, ['OPEN', 'CLOSED', 'TALLIED', 'ARCHIVED'], OPEN_MINUTES + 3);
  if (opened.status !== 'OPEN') throw new Error(`Process #${processId} is ${opened.status}, not OPEN`);
} finally {
  if (browser) await browser.close();
}
log(`process #${processId} OPEN; ${voters.length} synthetic voters`);

// ---------- 2. tokens ----------
const links = await pool(voters, 5, (v) => waitFor(v.email, 0, (t) => (t.match(/\/votar\/([A-Za-z0-9_-]{64})/) ?? [])[1], 'invitation'));
// Voter-access can lag behind election-service right after opening
for (let i = 0; i < 30; i++) {
  const s = await http('GET', `${GW}/api/v1/voter-access/links/${links[0]}`, { ok: [200, 404, 422] });
  if (s.status === 200 && s.data?.status === 'OPEN') break;
  await sleep(2000);
}
const firstAt = Date.now();
const first = await pool(voters, 5, (v, i) => enter(v, links[i]));
first.forEach((a, i) => { if (!a.votingToken) result.invalid.push(`voter ${i + 1} got no token at the start (already voted?)`); });
log('first tokens ready; waiting for the resend time for case B…');
await sleep(Math.max(0, RESEND_WAIT_MS - (Date.now() - firstAt)));
const second = await pool(voters.slice(REPS), 5, (v, i) => enter(v, links[REPS + i]));
log('second tokens of case B ready');

// ---------- 3. bursts ----------
const { data: ballot } = await http('GET', `${GW}/api/v1/ballot-box/processes/${processId}/ballot`, { headers: { 'X-Voting-Token': first[0].votingToken } });
const optionIds = ballot.options.map((o) => o.id);
const selections = [{ optionId: optionIds[0] }, { optionId: optionIds[1] }, { blank: true }];
result.repetitions = [];
for (let r = 0; r < REPS; r++) {
  const a = await burst(processId, Array.from({ length: BURST }, (_, k) =>
    ({ token: first[r].votingToken, selection: selections[k % 3], label: 'T' })));
  const t1 = first[REPS + r].votingToken; const t2 = second[r].votingToken;
  const b = await burst(processId, Array.from({ length: BURST }, (_, k) =>
    ({ token: k % 2 ? t2 : t1, selection: selections[k % 3], label: k % 2 ? 'T2' : 'T1' })));
  const rep = {
    repetition: r + 1,
    A: { statuses: tally(a), accepted: a.filter((x) => x.status === 201).length, maxMs: Math.max(...a.map((x) => x.ms)) },
    B: { statuses: tally(b), accepted: b.filter((x) => x.status === 201).length, acceptedWith: [...new Set(b.filter((x) => x.status === 201).map((x) => x.token))],
      maxMs: Math.max(...b.map((x) => x.ms)) },
  };
  rep.A.ok = rep.A.accepted === 1 && rep.A.statuses[409] === BURST - 1;
  rep.B.ok = rep.B.accepted === 1;
  for (const s of INVALID) if (rep.A.statuses[s] || rep.B.statuses[s]) result.invalid.push(`repetition ${r + 1}: responses ${s}`);
  result.repetitions.push(rep);
  log(`rep ${r + 1}: A ${JSON.stringify(rep.A.statuses)} → ${rep.A.ok ? 'OK' : 'FAIL'} · B ${JSON.stringify(rep.B.statuses)} → ${rep.B.ok ? 'OK' : 'FAIL'}`);
}

// ---------- 4. case C ----------
result.C = [];
for (let r = 0; r < REPS; r++) {
  const again = await enter(voters[r], links[r]);
  const reuse = await burst(processId, [{ token: first[r].votingToken, selection: selections[0], label: 'T' }]);
  result.C.push({ repetition: r + 1, hasVoted: again.hasVoted === true, newToken: Boolean(again.votingToken), reuseStatus: reuse[0].status,
    ok: again.hasVoted === true && !again.votingToken && reuse[0].status === 409 });
}
log(`case C: ${result.C.filter((c) => c.ok).length}/${REPS} OK`);

// ---------- 5. counts ----------
const accepted = result.repetitions.reduce((n, r) => n + r.A.accepted + r.B.accepted, 0);
const { data: chain } = await http('POST', `${GW}/api/v1/ballot-box/processes/${processId}/audit-events/verification`, { token: auditor });
let voteEvents = 0;
for (let page = 0; ; page++) {
  const { data } = await http('GET', `${GW}/api/v1/ballot-box/processes/${processId}/audit-events?page=${page}&size=200`, { token: auditor });
  voteEvents += data.items.filter((e) => e.type === 'VOTE_RECEIVED').length;
  if ((page + 1) * data.size >= data.totalItems || data.items.length === 0) break;
}
let votesCast = -1;
for (let i = 0; i < 6; i++) {
  ({ data: { votesCast } } = await http('GET', `${GW}/api/v1/voter-access/processes/${processId}/participation`, { token: admin }));
  if (votesCast === accepted) break;
  await sleep(5000);
}
const votes = psql('pg-ballot', 'ballot_box_db', `select status, count(*) from votes where process_id = ${processId} group by status`);
const receipts = psql('pg-ballot', 'ballot_box_db', `select status, count(*) from receipts where process_id = ${processId} group by status`);
const tokens = psql('pg-main', 'voter_access_db', `select status, count(*) from voting_tokens where process_id = ${processId} group by status`);
result.counts = { accepted201: accepted, countableVotes: votes.COUNTABLE ?? 0, substitutedVotes: votes.SUBSTITUTED ?? 0,
  validReceipts: receipts.VALID ?? 0, voteEvents, chainIntact: chain.intact, eventsChecked: chain.eventsChecked,
  votesCast, tokensByStatus: tokens };
const c = result.counts;
const N = accepted;
const countsOk = c.countableVotes === N && c.substitutedVotes === 0 && c.validReceipts === N && c.voteEvents === N
  && c.votesCast === N && (tokens.CONSUMED ?? 0) === N && c.chainIntact;
const fiveXX = result.repetitions.reduce((n, r) => n + Object.entries({ ...r.A.statuses }).concat(Object.entries(r.B.statuses))
  .filter(([s]) => Number(s) >= 500).reduce((m, [, v]) => m + v, 0), 0);
result.fiveXX = fiveXX;
result.criterion = {
  A: result.repetitions.every((r) => r.A.ok), B: result.repetitions.every((r) => r.B.ok), C: result.C.every((x) => x.ok), counts: countsOk,
};
result.rejected = result.repetitions.some((r) => r.A.accepted > 1 || r.B.accepted > 1) || c.countableVotes > N;
result.valid = result.invalid.length === 0;
result.decision = !result.valid ? 'NO VÁLIDA: repetir con un RNF12_RUN nuevo'
  : Object.values(result.criterion).every(Boolean) ? 'ACEPTADO' : result.rejected ? 'RECHAZADO' : 'NO SE CUMPLE (ver detalle)';
result.finishedAt = new Date().toISOString();

await deleteReadMails();
const dir = join(ROOT, 'docs', 'evaluation', 'resultados-rnf12');
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, `rnf12-ejecucion-${RUN}.json`), JSON.stringify(result, null, 2), 'utf8');

console.log(`
RNF-12 · ejecución ${RUN} · proceso #${processId} · commit ${result.version.commit}
- A (mismo token, ${BURST} a la vez): ${result.repetitions.map((r) => r.A.accepted).join(' / ')} votos aceptados por repetición → ${result.criterion.A ? 'cumple' : 'NO cumple'}
- B (dos tokens, ${BURST} a la vez): ${result.repetitions.map((r) => `${r.B.accepted} (${r.B.acceptedWith.join('+') || '—'})`).join(' / ')} → ${result.criterion.B ? 'cumple' : 'NO cumple'}
- C (después de votar): ${result.C.filter((x) => x.ok).length} de ${REPS} sin token nuevo y token usado con 409 → ${result.criterion.C ? 'cumple' : 'NO cumple'}
- Recuentos (N = ${N}): COUNTABLE ${c.countableVotes}, SUBSTITUTED ${c.substitutedVotes}, recibos VALID ${c.validReceipts}, eventos ${c.voteEvents}, participación ${c.votesCast}, tokens ${JSON.stringify(tokens)}; cadena ${c.chainIntact ? 'íntegra' : 'ROTA'} → ${countsOk ? 'cumple' : 'NO cumple'}
- Respuestas 5xx: ${fiveXX}
- Validez: ${result.valid ? 'válida' : `NO válida: ${result.invalid.join('; ')}`}
- DECISIÓN: ${result.decision}
Guardado: docs/evaluation/resultados-rnf12/rnf12-ejecucion-${RUN}.json`);
