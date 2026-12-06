// Shared helpers of the evaluation scripts (RNF-7 onwards; rnf12-unicidad.mjs keeps its own copy as measured).
// Local development only. Nothing here prints tokens, codes, links or passwords.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  ROOT, GW, MAILPIT, log, sleep, http, mails, mailText, sixDigits, readInfraEnv, createKeycloakAdmin, createLogin,
  ensureOrganization,
} from '../../demo/lib/common.mjs';

export const SERVICES = { 'identity-service': 8081, 'election-service': 8082, 'voter-access-service': 8083,
  'ballot-box-service': 8084, 'api-gateway': 8000 };
export const SEC = {
  org: { id: 'SEC', name: 'Organización de pruebas de seguridad' },
  managers: {
    admin: { fullName: 'Administración de pruebas SEC', email: 'admin.sec@verivoto.test', role: 'ADMIN' },
    censo: { fullName: 'Gestión del censo SEC', email: 'censo.sec@verivoto.test', role: 'CENSUS_MANAGER' },
    auditor: { fullName: 'Auditoría SEC', email: 'auditor.sec@verivoto.test', role: 'AUDITOR' },
  },
};

export const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();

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
  const m = readFileSync(file, 'utf8').slice(0, 4000)
    .match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[+-]\d{2}:\d{2}|Z))/m);
  return m ? Date.parse(m[1]) : NaN;
}

/**
 * Which version answers (lesson of H1c series B): no uncommitted files in `paths`, no source newer than its jar, and
 * every service started (first line of its log) after its jar was built. Returns { commit, invalid[], services }.
 */
export function checkVersion(paths = ['backend']) {
  const commit = git('rev-parse', '--short', 'HEAD');
  const invalid = [];
  const dirty = git('status', '--porcelain', '--', ...paths).split('\n').filter(Boolean).length;
  if (dirty) invalid.push(`${dirty} uncommitted files in ${paths.join(', ')}: the commit does not identify the version`);
  const services = {};
  for (const name of Object.keys(SERVICES)) {
    const dir = join(ROOT, 'backend', 'services', name);
    const jar = join(dir, 'target', `${name}-0.0.1-SNAPSHOT.jar`);
    const out = join(ROOT, '.local', 'logs', `${name}.out.log`);
    if (!existsSync(jar) || !existsSync(out)) { services[name] = { ok: false, why: 'jar or log missing' }; invalid.push(`${name}: jar or log missing`); continue; }
    const jarTime = statSync(jar).mtimeMs;
    const sourcesTime = newestFile([join(dir, 'src', 'main'), join(dir, 'pom.xml'), join(ROOT, 'backend', 'pom.xml')]);
    const startTime = logStart(out);
    const why = [];
    if (sourcesTime > jarTime) why.push('a source file is newer than the jar (start with -Build)');
    if (Number.isNaN(startTime)) why.push('start time not found in the log');
    else if (startTime + 1000 < jarTime) why.push('service started before its jar was built (old process?)');
    services[name] = { ok: why.length === 0, jarBuilt: new Date(jarTime).toISOString(),
      started: Number.isNaN(startTime) ? null : new Date(startTime).toISOString(), why: why.join('; ') };
    if (why.length) invalid.push(`${name}: ${why.join('; ')}`);
  }
  return { commit, invalid, services };
}

export async function checkHealth() {
  for (const [name, port] of Object.entries(SERVICES)) {
    const { data } = await http('GET', `http://localhost:${port}/actuator/health`, { ok: [200, 503] });
    if (data?.status !== 'UP') throw new Error(`${name} is not UP`);
  }
}

export async function pool(items, limit, work) {
  const out = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await work(items[i], i); }
  }));
  return out;
}

/** Mailpit reader that remembers what it read, so only those messages are deleted at the end. */
export function mailbox() {
  const read = [];
  async function waitFor(to, since, pick, label) {
    for (let i = 0; i < 90; i++) {
      for (const m of await mails(to, since)) {
        const value = pick(await mailText(m.ID));
        if (value) { read.push(m.ID); return value; }
      }
      await sleep(2000);
    }
    throw new Error(`Mail not received (${label}) for one synthetic voter`);
  }
  const invitation = (email) => waitFor(email, 0, (t) => (t.match(/\/votar\/([A-Za-z0-9_-]{64})/) ?? [])[1], 'invitation');
  const code = (email, since) => waitFor(email, since, (t) => (!t.includes('/votar/') && sixDigits(t)) || null, 'code');
  async function deleteRead() {
    for (let i = 0; i < read.length; i += 200) {
      const batch = read.slice(i, i + 200);
      if (batch.length) await http('DELETE', `${MAILPIT}/api/v1/messages`, { body: { IDs: batch } }); // never empty: empty = all
    }
  }
  return { waitFor, invitation, code, deleteRead };
}

/** Asks for a voter code, waiting while it is too soon or the process is not open yet in voter-access. */
export async function requestCode(link) {
  for (let i = 0; i < 12; i++) {
    const res = await http('POST', `${GW}/api/v1/voter-access/links/${link}/otp`, { ok: [200, 202, 409, 422, 429] });
    if (res.status === 200 || res.status === 202) return Date.now();
    await sleep(10_000);
  }
  throw new Error('Code request refused for one synthetic voter');
}

/** Logs in the SEC accounts (creating the organization the first time). Returns { login, tokens }. */
export async function secLogin(browser, password, roles = ['admin', 'censo', 'auditor']) {
  const kc = createKeycloakAdmin(readInfraEnv(), password);
  const safeSetPassword = async (adm, username) => {
    try { await kc.setPassword(adm, username); } catch (e) {
      if (e.status !== 400 || !String(e).includes('invalidPasswordHistory')) throw e;
      log(`password reset skipped (password history): ${username}`);
    }
  };
  const login = createLogin(browser, password);
  const adm = await kc.token();
  await kc.ensureIdentityViewRealm(adm);
  const superadminEmail = (await kc.user(adm, 'superadmin')).email;
  await safeSetPassword(adm, 'superadmin');
  const superadmin = await login('superadmin', superadminEmail);
  await ensureOrganization(superadmin, { ...SEC.org, managers: SEC.managers });
  const tokens = { superadmin };
  const at = { superadmin: Date.now() };
  const emails = { superadmin: superadminEmail };
  for (const role of roles) {
    await safeSetPassword(adm, SEC.managers[role].email);
    tokens[role] = await login(SEC.managers[role].email); at[role] = Date.now();
  }
  // Access tokens live 5 minutes (D-24): `fresh(role)` logs in again after 4, for scripts that run longer.
  // `superadmin` is enumerable since RNF-13 part 2; earlier scripts read only their roles.
  Object.defineProperty(tokens, 'fresh', { enumerable: false, value: async (role) => {
    if (Date.now() - at[role] > 240_000) {
      tokens[role] = role === 'superadmin' ? await login('superadmin', emails.superadmin) : await login(SEC.managers[role].email);
      at[role] = Date.now();
    }
    return tokens[role];
  } });
  return tokens;
}

/** Aggregated counts by status (never row data), from a database container of infra/compose.yaml. */
export function psqlCounts(service, db, sql) {
  const out = execFileSync('docker', ['compose', '-f', 'infra/compose.yaml', '--env-file', 'infra/.env', 'exec', '-T',
    service, 'psql', '-U', 'postgres', '-d', db, '-tA', '-F', ',', '-c', sql], { cwd: ROOT, encoding: 'utf8' });
  return out.trim().split(/\r?\n/).filter(Boolean).map((l) => l.split(','));
}

/** Runs SQL statements as the superuser of a database container (manipulation tests only; synthetic processes). */
export function psqlExec(service, db, sql) {
  return execFileSync('docker', ['compose', '-f', 'infra/compose.yaml', '--env-file', 'infra/.env', 'exec', '-T',
    service, 'psql', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', db, '-tA', '-c', sql], { cwd: ROOT, encoding: 'utf8' }).trim();
}

/** Rows of a query as arrays of strings (synthetic processes only; callers keep them in .local, never in the repo). */
export function psqlRows(service, db, sql) {
  return psqlCounts(service, db, sql);
}

/**
 * RNF-11, RNF-16 (04/12/2026): census with `voters` (CSV import by the census manager) and a scheduled SINGLE_CHOICE
 * process with two options, opening in `opensInMin` and closing `openForMin` later. Returns { processId, censusId }.
 */
export async function prepareSecProcess(tokens, { title, voters, opensInMin, openForMin, description }) {
  const { iso, ensureCensus, ensureScheduledProcess } = await import('../../demo/lib/common.mjs');
  const census = await ensureCensus(await tokens.fresh('censo'), title.es);
  if (!census.frozen) {
    const csv = ['full_name,email,phone,institutional_id,preferred_language',
      ...voters.map((v) => `${v.fullName},${v.email},,,es`)].join('\n');
    const form = new FormData();
    form.append('file', new Blob([csv], { type: 'text/csv' }), 'censo.csv');
    await http('POST', `${GW}/api/v1/censuses/${census.id}/imports?dryRun=false&discardInvalidLines=false`,
      { token: await tokens.fresh('censo'), multipart: form });
  }
  const opensAt = Date.now() + opensInMin * 60_000;
  const proc = await ensureScheduledProcess(await tokens.fresh('admin'), {
    censusId: census.id, title, description, opensAt: iso(opensAt), closesAt: iso(opensAt + openForMin * 60_000),
    defaultLanguage: 'es', resultsVisibility: 'CENSUS_ONLY', voterAuthentication: 'EMAIL_CODE',
    ballot: { voteType: 'SINGLE_CHOICE', blankVoteEnabled: false, question: { es: '¿Opción de prueba?', en: 'Test option?' },
      options: [{ position: 1, text: { es: 'Opción A', en: 'Option A' } }, { position: 2, text: { es: 'Opción B', en: 'Option B' } }] },
  });
  if (!['DRAFT', 'SCHEDULED'].includes(proc.status)) throw new Error(`Process «${title.es}» already exists (${proc.status}); use a new run number`);
  return { processId: proc.id, censusId: census.id, opensAt, closesAt: opensAt + openForMin * 60_000 };
}

/** One synthetic voter votes through the gateway like the PWA (code, ballot, vote). Returns { receipt, token, optionIds }. */
export async function castVote(box, voter, link, processId, optionIndex) {
  const since = await requestCode(link);
  const code = await box.code(voter.email, since);
  const { data: access } = await http('POST', `${GW}/api/v1/voter-access/links/${link}/otp/verify`, { body: { code } });
  if (!access.votingToken) throw new Error('no voting token (already voted?)');
  const { data: ballot } = await http('GET', `${GW}/api/v1/ballot-box/processes/${processId}/ballot`,
    { headers: { 'X-Voting-Token': access.votingToken } });
  const optionIds = ballot.options.map((o) => o.id);
  const { data } = await http('POST', `${GW}/api/v1/ballot-box/processes/${processId}/votes`,
    { body: { votingToken: access.votingToken, selection: { optionId: optionIds[optionIndex] } } });
  return { receipt: data.receiptCode, token: access.votingToken, optionIds };
}
