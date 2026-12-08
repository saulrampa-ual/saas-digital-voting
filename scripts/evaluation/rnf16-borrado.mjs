// RNF-16 (personal data: inventory and erasure end to end) · local environment only. Protocol and criterion, fixed
// before measuring (04/12/2026): docs/evaluation/datos-personales-rnf16.md.
//
// Organization SEC. P1 is in a census never used by a process; P2 votes in a process that is then tallied. Through the
// gateway, as ADMIN: search both, export P2 (must carry no vote data), erase both; then, as superuser and only with
// counts, look for their email and name in every database; check that P2's process (votes, participation, hashes,
// chain) did not change and that a new search finds nobody. Also compares the personal columns of every database with
// the inventory of the protocol. The result file stores counts and checks only, never personal data.
//
// Usage, from the repository root, with the stack started by `scripts\dev\start-services.ps1 -Build`:
//   $env:DEMO_PASSWORD = <password of the management accounts>; $env:RNF16_RUN = "1"
//   node scripts/evaluation/rnf16-borrado.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, GW, log, sleep, http, demoPassword, loadChromium, waitStatus, ensureCensus } from '../demo/lib/common.mjs';
import { checkVersion, checkHealth, secLogin, mailbox, psqlCounts, psqlRows, prepareSecProcess, castVote } from './lib/evaluation.mjs';

const RUN = Number(process.env.RNF16_RUN ?? 1);
if (!Number.isInteger(RUN) || RUN < 1) throw new Error('RNF16_RUN must be 1, 2, 3…');
const mark = `${RUN}-${Date.now().toString(36)}`;
const P1 = { fullName: `Persona sintética RNF16 uno ${mark}`, email: `rnf16.uno.${mark}@verivoto.test` };
const P2 = { fullName: `Persona sintética RNF16 dos ${mark}`, email: `rnf16.dos.${mark}@verivoto.test` };
const FILLER = { fullName: `Persona sintética RNF16 tres ${mark}`, email: `rnf16.tres.${mark}@verivoto.test` };
const TITLE = { es: `RNF-16 borrado · ejecución ${RUN}`, en: `RNF-16 erasure · run ${RUN}` };
const OUT = join(ROOT, 'docs', 'evaluation', 'resultados-rnf16');
mkdirSync(OUT, { recursive: true });
const result = { run: RUN, startedAt: new Date().toISOString(), invalid: [], steps: {} };

// Personal columns allowed by the inventory (datos-personales-rnf16.md, section 1)
const INVENTORY = {
  identity_db: ['management_users.full_name', 'management_users.email', 'admin_actions.actor_name', 'api_keys.created_by_name'],
  // admin_action_outbox.payload (actor_name of a management user until identity-service accepts it): added to the
  // inventory on 07/12/2026, after run 2 found it outside (datos-personales-rnf16.md, section 1)
  election_db: ['voters.full_name', 'voters.email', 'voters.phone', 'voters.institutional_id', 'process_sync.payload',
    'admin_action_outbox.payload'],
  voter_access_db: ['roll_entries.display_name', 'roll_entries.email', 'admin_action_outbox.payload'],
  ballot_box_db: ['admin_action_outbox.payload'],
};
const PERSONAL = /\.(email|full_name|display_name|phone|institutional_id|actor_name|created_by_name|payload|ip|ip_address|user_agent|address|birth_date)$/i;
const DB_SERVICE = { identity_db: 'pg-main', election_db: 'pg-main', voter_access_db: 'pg-main', ballot_box_db: 'pg-ballot' };

result.version = checkVersion();
result.invalid.push(...result.version.invalid);
await checkHealth();
log(`commit ${result.version.commit}; version check: ${result.invalid.length ? 'NOT valid' : 'OK'}`);

// ---------- 0. inventory against the real schemas ----------
result.steps.inventory = {};
for (const [db, allowed] of Object.entries(INVENTORY)) {
  const cols = psqlRows(DB_SERVICE[db], db, `select table_name || '.' || column_name from information_schema.columns
    where table_schema = 'public'`).map((r) => r[0]).filter((c) => PERSONAL.test(`.${c.split('.')[1]}`));
  result.steps.inventory[db] = { found: cols, notInInventory: cols.filter((c) => !allowed.includes(c)) };
}
const inventoryOk = Object.values(result.steps.inventory).every((x) => x.notInInventory.length === 0);

// ---------- 1. data: P1 in an unused census, P2 votes in a process that is tallied ----------
const browser = await loadChromium().launch();
let tokens; let processId; let closesAt;
try {
  tokens = await secLogin(browser, demoPassword());
  const unused = await ensureCensus(await tokens.fresh('censo'), `RNF-16 censo sin usar · ${RUN}`);
  const form = new FormData();
  form.append('file', new Blob([`full_name,email,phone,institutional_id,preferred_language\n${P1.fullName},${P1.email},,,es`],
    { type: 'text/csv' }), 'p1.csv');
  await http('POST', `${GW}/api/v1/censuses/${unused.id}/imports?dryRun=false&discardInvalidLines=false`,
    { token: await tokens.fresh('censo'), multipart: form });
  ({ processId, closesAt } = await prepareSecProcess(tokens, { title: TITLE, voters: [P2, FILLER], opensInMin: 2, openForMin: 4,
    description: { es: 'Proceso sintético de la prueba de borrado (RNF-16).', en: 'Synthetic erasure test (RNF-16).' } }));
  result.processId = processId;
  const opened = await waitStatus(() => tokens.fresh('admin'), processId, ['OPEN', 'CLOSED', 'TALLIED'], 6);
  if (opened.status !== 'OPEN') throw new Error(`process #${processId} is ${opened.status}, not OPEN`);
} catch (e) {
  await browser.close();
  throw e;
}
// The browser stays open: tokens.fresh() logs in again after the vote, during the wait for the tally (06/12/2026:
// «browser.newContext: Target page, context or browser has been closed»)
const box = mailbox();
const link = await box.invitation(P2.email);
for (let i = 0; i < 30; i++) {
  const s = await http('GET', `${GW}/api/v1/voter-access/links/${link}`, { ok: [200, 404, 422] });
  if (s.status === 200 && s.data?.status === 'OPEN') break;
  await sleep(2000);
}
const cast = await castVote(box, P2, link, processId, 0);
log('P2 voted; waiting for the closing and the tally…');
while (Date.now() < closesAt) await sleep(10_000);
await waitStatus(() => tokens.fresh('admin'), processId, ['TALLIED', 'ARCHIVED'], 15);

const snapshot = async () => {
  const { data: r } = await http('GET', `${GW}/api/v1/ballot-box/processes/${processId}/results`, { token: await tokens.fresh('admin') });
  const { data: v } = await http('POST', `${GW}/api/v1/ballot-box/processes/${processId}/audit-events/verification`,
    { token: await tokens.fresh('auditor') });
  return { totalVotes: r.totalVotes, eligibleVoters: r.eligibleVoters, participation: r.participation,
    finalHash: r.finalHash, resultHash: r.resultHash, intact: v.intact };
};
const before = await snapshot();
const privacy = async (path, body, ok = [200]) => http('POST', `${GW}/api/v1/privacy/${path}`,
  { token: await tokens.fresh('admin'), body, ok: [...ok, 404] });

// ---------- 2. search ----------
const s1 = await privacy('search', { query: P1.email });
const s2 = await privacy('search', { query: P2.email });
result.steps.search = { p1: { status: s1.status, erasure: s1.data?.entries?.map((e) => e.erasure) },
  p2: { status: s2.status, erasure: s2.data?.entries?.map((e) => e.erasure) } };

// ---------- 3. export of P2 without vote data ----------
const ex = await privacy('export', { query: P2.email });
const exported = JSON.stringify(ex.data ?? {});
result.steps.export = { status: ex.status,
  containsReceipt: exported.includes(cast.receipt), containsToken: exported.includes(cast.token),
  containsOption: /Opci[oó]n [AB]|"optionId"|"option"/.test(exported), containsPerson: exported.includes(P2.email) };
const exportOk = ex.status === 200 && result.steps.export.containsPerson && !result.steps.export.containsReceipt
  && !result.steps.export.containsToken && !result.steps.export.containsOption;

// ---------- 4. erasure ----------
const e1 = await privacy('erasure', { query: P1.email, confirmed: true }, [200, 409]);
const e2 = await privacy('erasure', { query: P2.email, confirmed: true }, [200, 409]);
result.steps.erasure = { p1: { status: e1.status, ...e1.data }, p2: { status: e2.status, ...e2.data } };
await sleep(20_000); // the ANONYMIZE message travels to voter-access through the outbox

// ---------- 5. what is left in the databases (counts only) ----------
const people = [P1, P2];
const like = (col) => people.map((p) => `${col} ilike '%${p.email}%' or ${col} ilike '%${p.fullName}%'`).join(' or ');
const count = (service, db, sql) => Number(psqlCounts(service, db, sql)[0]?.[0] ?? -1);
result.steps.leftovers = {
  'election_db.voters': count('pg-main', 'election_db', `select count(*) from voters where ${like('email')} or ${like('full_name')}`),
  'election_db.process_sync': count('pg-main', 'election_db', `select count(*) from process_sync where ${like("coalesce(payload, '')")}`),
  'voter_access_db.roll_entries': count('pg-main', 'voter_access_db', `select count(*) from roll_entries where ${like('email')} or ${like('display_name')}`),
  'identity_db.admin_actions': count('pg-main', 'identity_db', `select count(*) from admin_actions where ${like("coalesce(object_label, '')")} or ${like("coalesce(detail, '')")}`),
};
const leftoversOk = Object.values(result.steps.leftovers).every((n) => n === 0);

// ---------- 6. the process did not change; nobody is found ----------
const after = await snapshot();
result.steps.process = { before, after, unchanged: JSON.stringify(before) === JSON.stringify(after) && after.intact === true };
const again1 = await privacy('search', { query: P1.email });
const again2 = await privacy('search', { query: P2.email });
result.steps.searchAgain = { p1: again1.status, p2: again2.status };
const notFound = [again1, again2].every((r) => r.status === 404 || (r.data?.entries ?? []).length === 0);

// ---------- 7. decision (datos-personales-rnf16.md, section 3) ----------
result.criteria = { inventoryOk, exportOk, leftoversOk, processUnchanged: result.steps.process.unchanged, notFound };
result.decision = result.invalid.length ? 'NO VÁLIDA (repetir)'
  : Object.values(result.criteria).every(Boolean) ? 'SE CUMPLE' : 'NO SE CUMPLE';
result.finishedAt = new Date().toISOString();
const file = join(OUT, `ejecucion-${RUN}.json`);
writeFileSync(file, JSON.stringify(result, null, 2));
await box.deleteRead();
log(`${result.decision} · ${file}`);
await browser.close();
