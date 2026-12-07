// RNF-11 (secret of the vote, no correlation) · local environment only. Protocol and criterion, fixed before measuring
// (04/12/2026): docs/evaluation/secreto-rnf11.md.
//
// 20 synthetic voters of organization SEC vote ONE BY ONE (worst case) in a random order with a random option. After the
// tally the script plays the attackers: A reads the ballot-box database, B the voter-access database, C the logs of the
// five services. For each pairing method it counts how many voters it matches with their option and compares it with
// 10 000 random permutations (p-value). The ground truth (who voted what) is written only to .local/rnf11/, never to
// the repository; the result file in docs/evaluation/resultados-rnf11/ has only counts, p-values and checks.
//
// Usage, from the repository root, with the stack started by `scripts\dev\start-services.ps1 -Build`:
//   $env:DEMO_PASSWORD = <password of the management accounts>; $env:RNF11_RUN = "1"
//   node scripts/evaluation/rnf11-no-correlacion.mjs
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, GW, log, sleep, http, demoPassword, loadChromium, waitStatus } from '../demo/lib/common.mjs';
import { checkVersion, checkHealth, secLogin, mailbox, psqlRows, prepareSecProcess, castVote } from './lib/evaluation.mjs';

const RUN = Number(process.env.RNF11_RUN ?? 1);
if (!Number.isInteger(RUN) || RUN < 1) throw new Error('RNF11_RUN must be 1, 2, 3…');
const N = 20;
const PERMUTATIONS = 10_000;
const pad = (n) => String(n).padStart(2, '0');
const voters = Array.from({ length: N }, (_, i) => ({
  fullName: `Votante sintético RNF-11 ${RUN}-${pad(i + 1)}`, email: `rnf11-${RUN}-${pad(i + 1)}@verivoto.test` }));
const TITLE = { es: `RNF-11 no correlación · ejecución ${RUN}`, en: `RNF-11 no correlation · run ${RUN}` };
const OUT = join(ROOT, 'docs', 'evaluation', 'resultados-rnf11');
const SECRET = join(ROOT, '.local', 'rnf11');
mkdirSync(OUT, { recursive: true });
mkdirSync(SECRET, { recursive: true });
const result = { run: RUN, startedAt: new Date().toISOString(), n: N, invalid: [], methods: [], checks: {} };

// ---------- 0. version ----------
result.version = checkVersion();
result.invalid.push(...result.version.invalid);
await checkHealth();
log(`commit ${result.version.commit}; version check: ${result.invalid.length ? 'NOT valid' : 'OK'}`);

// ---------- 1. process ----------
const browser = await loadChromium().launch();
let tokens; let processId; let closesAt;
try {
  tokens = await secLogin(browser, demoPassword());
  ({ processId, closesAt } = await prepareSecProcess(tokens, { title: TITLE, voters, opensInMin: 2, openForMin: 20,
    description: { es: 'Proceso sintético de la prueba de no correlación (RNF-11).', en: 'Synthetic no-correlation test (RNF-11).' } }));
  result.processId = processId;
  const opened = await waitStatus(() => tokens.fresh('admin'), processId, ['OPEN', 'CLOSED', 'TALLIED'], 6);
  if (opened.status !== 'OPEN') throw new Error(`process #${processId} is ${opened.status}, not OPEN`);
} catch (e) {
  await browser.close();
  throw e;
}
// The browser stays open: tokens.fresh() logs in again after the vote, during the wait for the tally (06/12/2026:
// «browser.newContext: Target page, context or browser has been closed»)
log(`process #${processId} OPEN`);

// ---------- 2. votes, one by one, random order and option ----------
const box = mailbox();
const links = {};
for (const v of voters) links[v.email] = await box.invitation(v.email);
for (let i = 0; i < 30; i++) { // voter-access learns the opening a little later
  const s = await http('GET', `${GW}/api/v1/voter-access/links/${links[voters[0].email]}`, { ok: [200, 404, 422] });
  if (s.status === 200 && s.data?.status === 'OPEN') break;
  await sleep(2000);
}
const order = voters.map((v) => v).sort(() => Math.random() - 0.5);
const truth = []; const receipts = []; const votingTokens = [];
for (const v of order) {
  const option = Math.random() < 0.5 ? 0 : 1;
  const cast = await castVote(box, v, links[v.email], processId, option);
  truth.push({ email: v.email, option });
  receipts.push(cast.receipt); votingTokens.push(cast.token);
  log(`vote ${truth.length}/${N} cast`);
}
writeFileSync(join(SECRET, `verdad-${RUN}.json`), JSON.stringify({ processId, truth }, null, 2)); // .local only
log('all votes cast; waiting for the closing and the tally…');
while (Date.now() < closesAt) await sleep(15_000);
await waitStatus(() => tokens.fresh('admin'), processId, ['TALLIED', 'ARCHIVED'], 15);

// ---------- 3. what each attacker sees ----------
// A: options in the physical order of the rows (insertion order) and the vote events of the chain
const aVotes = psqlRows('pg-ballot', 'ballot_box_db', `select option_id from votes where process_id = ${processId} order by ctid`)
  .map((r) => Number(r[0]));
const optionIds = [...new Set(aVotes)].sort((x, y) => x - y);
const aOptions = aVotes.map((id) => optionIds.indexOf(id));
// B: the people of the roll and every time or order voter-access keeps for them
const bRows = (sql) => psqlRows('pg-main', 'voter_access_db', sql);
const entryEmail = Object.fromEntries(bRows(`select id, email from roll_entries where process_id = ${processId}`));
const orderBy = (sql) => bRows(sql).map((r) => entryEmail[r[0]]).filter(Boolean);
const bOrders = {
  'B: hora del último código (access_credentials.otp_sent_at)': orderBy(`select c.roll_entry_id from access_credentials c
     join roll_entries r on r.id = c.roll_entry_id where r.process_id = ${processId} and c.otp_sent_at is not null order by c.otp_sent_at`),
  'B: caducidad del token de voto (voting_tokens.expires_at)': orderBy(`select roll_entry_id from voting_tokens
     where process_id = ${processId} and status = 'CONSUMED' order by expires_at`),
  'B: orden físico de voting_tokens': orderBy(`select roll_entry_id from voting_tokens
     where process_id = ${processId} and status = 'CONSUMED' order by ctid`),
  'B: orden físico de participation': orderBy(`select p.roll_entry_id from participation p join roll_entries r
     on r.id = p.roll_entry_id where r.process_id = ${processId} and p.has_voted order by p.ctid`),
};
const optionOf = Object.fromEntries(truth.map((t) => [t.email, t.option]));
function matches(emails, options) {
  let hits = 0;
  for (let i = 0; i < Math.min(emails.length, options.length); i++) if (optionOf[emails[i]] === options[i]) hits++;
  return hits;
}
function pValue(emails, options, observed) {
  let atLeast = 0;
  const shuffled = [...options];
  for (let k = 0; k < PERMUTATIONS; k++) {
    for (let i = shuffled.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; }
    if (matches(emails, shuffled) >= observed) atLeast++;
  }
  return atLeast / PERMUTATIONS;
}
for (const [method, emails] of Object.entries(bOrders)) {
  if (emails.length !== N) { result.methods.push({ method, usable: false, rows: emails.length }); continue; }
  const hits = matches(emails, aOptions);
  const p = pValue(emails, aOptions, hits);
  result.methods.push({ method: `${method} × A: orden físico de votes`, usable: true, hits, of: N, p,
    passes: p >= 0.01 && hits < N });
  log(`${method}: ${hits}/${N}, p = ${p}`);
}
result.checks.sameDay = new Set(bRows(`select p.voted_on from participation p join roll_entries r on r.id = p.roll_entry_id
  where r.process_id = ${processId} and p.has_voted`).map((r) => r[0])).size === 1;

// Shared identifiers between the two databases (any value of one found in the other)
const aValues = new Set(psqlRows('pg-ballot', 'ballot_box_db', `select id::text from votes where process_id = ${processId}
  union all select receipt_hash from receipts where process_id = ${processId}
  union all select payload_hash from audit_events where process_id = ${processId}
  union all select event_hash from audit_events where process_id = ${processId}`).map((r) => r[0]));
const bValues = bRows(`select id::text from roll_entries where process_id = ${processId}
  union all select token_hash from voting_tokens where process_id = ${processId}
  union all select coalesce(link_hash, '') from access_credentials c join roll_entries r on r.id = c.roll_entry_id where r.process_id = ${processId}`)
  .map((r) => r[0]).filter(Boolean);
result.checks.sharedIdentifiers = bValues.filter((v) => aValues.has(v)).length;

// Identity columns in A and vote columns in B (schema)
const aCols = psqlRows('pg-ballot', 'ballot_box_db', `select table_name || '.' || column_name from information_schema.columns
  where table_schema = 'public'`).map((r) => r[0]);
result.checks.identityColumnsInA = aCols.filter((c) => /\.(email|full_name|display_name|phone|roll_entry_id|voter_ref|voter_id|ip|ip_address|user_agent|institutional_id)$/i.test(c));
const bCols = bRows(`select table_name || '.' || column_name from information_schema.columns where table_schema = 'public'`).map((r) => r[0]);
result.checks.voteColumnsInB = bCols.filter((c) => /\.(option_id|option|receipt|receipt_code|receipt_hash|choice|selection)$/i.test(c));

// C: logs of the five services
const logDir = join(ROOT, '.local', 'logs');
let receiptLines = 0; let tokenLines = 0; let emailLines = 0; let emailWithVoteLines = 0;
for (const f of readdirSync(logDir).filter((x) => x.endsWith('.log'))) {
  for (const line of readFileSync(join(logDir, f), 'utf8').split('\n')) {
    const hasReceipt = receipts.some((r) => r && line.includes(r));
    const hasToken = votingTokens.some((t) => t && line.includes(t));
    const hasEmail = voters.some((v) => line.includes(v.email));
    if (hasReceipt) receiptLines++;
    if (hasToken) tokenLines++;
    if (hasEmail) emailLines++;
    if (hasEmail && (hasReceipt || hasToken || /Opci[oó]n [AB]|option_?id/i.test(line))) emailWithVoteLines++;
  }
}
result.checks.logs = { receiptLines, tokenLines, emailLines, emailWithVoteLines };

// ---------- 4. decision (criterion of secreto-rnf11.md, section 3) ----------
const usable = result.methods.filter((m) => m.usable);
const methodsPass = usable.length > 0 && usable.every((m) => m.passes);
const logsPass = receiptLines === 0 && tokenLines === 0 && emailWithVoteLines === 0;
const schemaPass = result.checks.sharedIdentifiers === 0 && result.checks.identityColumnsInA.length === 0
  && result.checks.voteColumnsInB.length === 0;
result.decision = result.invalid.length ? 'NO VÁLIDA (repetir)'
  : methodsPass && logsPass && schemaPass ? 'SE CUMPLE (falta la checklist voting-secrecy-guard)' : 'NO SE CUMPLE';
result.finishedAt = new Date().toISOString();
const file = join(OUT, `ejecucion-${RUN}.json`);
writeFileSync(file, JSON.stringify(result, null, 2));
await box.deleteRead();
log(`${result.decision} · ${file}`);
await browser.close();
