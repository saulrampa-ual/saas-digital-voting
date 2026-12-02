// RNF-13, part 1 (alterations of the ballot-box hash chain) · local environment only. Protocol, cases, declared limits
// and acceptance criterion: docs/evaluation/integridad-rnf13-cadena.md (fixed on 01/12/2026, before measuring).
//
// Thirteen synthetic processes (C0 control, C1–C8 and C11–C13 altered while open), three votes each (option 1,
// option 2, blank). The alterations are SQL run as the PostgreSQL superuser of pg-ballot, only on the rows of these
// processes. Detection: AUDITOR verification (intact = false), a CHAIN_BROKEN incident and a tally that does not
// publish after the closing time. After C0 is tallied: C9 changes the option of a vote (the result hash recomputed like
// the browser does must not match) and C10 changes the stored final hash (the verification must fail).
//
// THE ALTERED PROCESSES STAY BROKEN in the local database, on purpose (approved by the author on 01/12/2026).
// Vote secrecy: synthetic voters; it never prints or stores tokens, codes, links, receipts or vote rows.
//
// Usage, from the repository root, with the stack started by `scripts\dev\start-services.ps1 -Build`:
//   $env:DEMO_PASSWORD = <password of the management accounts, 12+ characters>
//   $env:RNF13_RUN = "1"
//   node scripts/evaluation/rnf13-cadena.mjs

import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, GW, log, sleep, iso, http, demoPassword, loadChromium, ensureCensus, ensureScheduledProcess } from '../demo/lib/common.mjs';
import { checkVersion, checkHealth, mailbox, requestCode, secLogin, psqlCounts, psqlExec, pool } from './lib/evaluation.mjs';

const RUN = Number(process.env.RNF13_RUN ?? 1);
if (!Number.isInteger(RUN) || RUN < 1) throw new Error('RNF13_RUN must be 1, 2, 3…');
const OPEN_IN_MS = 2 * 60_000;
const OPEN_FOR_MS = 5 * 60_000;
const TALLY_WAIT_MS = 90_000;
const OUT_DIR = join(ROOT, 'docs', 'evaluation', 'resultados-rnf13');
const TEXTS = ['Opción Uno', 'Opción Dos', 'Opción Tres'];
const fake = "md5('rnf13-a') || md5('rnf13-b')"; // a 64-character hex string that is no real hash
const opt = (p, pos) => `(select id from ballot_options where process_id = ${p} and position = ${pos})`;

/** Alterations while the process is open (after its three votes). */
const CASES = [
  { key: 'C0', what: 'control, sin alteración' },
  { key: 'C1', what: 'payload_hash del evento 3', sql: (p) => `update audit_events set payload_hash = ${fake} where process_id = ${p} and sequence = 3` },
  { key: 'C2', what: 'event_hash del evento 2', sql: (p) => `update audit_events set event_hash = ${fake} where process_id = ${p} and sequence = 2` },
  { key: 'C3', what: 'borrar el evento 3', sql: (p) => `delete from audit_events where process_id = ${p} and sequence = 3` },
  { key: 'C4', what: 'borrar el último evento (4)', sql: (p) => `delete from audit_events where process_id = ${p} and sequence = 4` },
  { key: 'C5', what: 'intercambiar el orden de los eventos 2 y 3', sql: (p) => `update audit_events set sequence = 1000 where process_id = ${p} and sequence = 2; `
      + `update audit_events set sequence = 2 where process_id = ${p} and sequence = 3; update audit_events set sequence = 3 where process_id = ${p} and sequence = 1000` },
  { key: 'C6', what: 'añadir un voto y un recibo sin evento', sql: (p) => `insert into votes (id, process_id, option_id, status) values (gen_random_uuid(), ${p}, ${opt(p, 1)}, 'COUNTABLE'); `
      + `insert into receipts (process_id, receipt_hash, status) values (${p}, md5(random()::text) || md5(random()::text), 'VALID')` },
  { key: 'C7', what: 'borrar un voto', sql: (p) => `delete from votes where id = (select id from votes where process_id = ${p} and option_id = ${opt(p, 1)} limit 1)` },
  { key: 'C8', what: 'intercambiar la posición de las opciones 1 y 2', sql: (p) => `update ballot_options set position = 0 where process_id = ${p} and position = 1; `
      + `update ballot_options set position = 1 where process_id = ${p} and position = 2; update ballot_options set position = 2 where process_id = ${p} and position = 0` },
  { key: 'C11', what: 'intercambiar los textos (es) de las opciones 1 y 2', sql: (p) => `update ballot_option_texts set text = '${TEXTS[1]}' where language = 'es' and option_id = ${opt(p, 1)}; `
      + `update ballot_option_texts set text = '${TEXTS[0]}' where language = 'es' and option_id = ${opt(p, 2)}` },
  { key: 'C12', what: 'cambiar el texto (es) de la pregunta', sql: (p) => `update ballot_questions set question = question || ' (alterada)' where process_id = ${p} and language = 'es'` },
  { key: 'C13', what: 'cambiar la opción de un voto antes del escrutinio (límite L1)', sql: (p) => `update votes set option_id = ${opt(p, 2)} where id = (select id from votes where process_id = ${p} and option_id = ${opt(p, 1)} limit 1)` },
];
const DETECT = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C11', 'C12'];
const result = { run: RUN, startedAt: new Date().toISOString(), invalid: [], cases: {} };
const mb = mailbox();
const sha256 = (t) => createHash('sha256').update(t, 'utf8').digest('hex');

/** RF-13 steps 6–8 like frontend/src/app/core/results/result-verifier.ts (D-37). */
function resultMatches(counted, shown) {
  const sorted = [...counted.votes].sort((a, b) => (a.voteId < b.voteId ? -1 : a.voteId > b.voteId ? 1 : 0));
  const votesHash = sha256(sorted.map((v) => `${v.voteId}:${v.optionId ?? 'blank'}`).join('\n'));
  const counts = new Map(counted.optionIds.map((id) => [id, 0]));
  let blank = 0;
  for (const v of counted.votes) { if (v.optionId === null) blank++; else counts.set(v.optionId, (counts.get(v.optionId) ?? 0) + 1); }
  const canonical = ['result', counted.processId, counted.finalHash, counted.eligibleVoters, counted.votes.length, blank,
    ...counted.optionIds.map((id) => `${id}:${counts.get(id) ?? 0}`), votesHash].join('|');
  const sameCounts = shown.blankVotes === blank && shown.totalVotes === counted.votes.length
    && shown.options.every((o) => counts.get(o.optionId) === o.votes);
  return sha256(canonical) === counted.resultHash && counted.resultHash === shown.resultHash && sameCounts;
}

// ---------- 0. version ----------
const version = checkVersion(['backend']);
result.version = { commit: version.commit, services: version.services };
result.invalid.push(...version.invalid);
await checkHealth();
log(`commit ${version.commit}; version check: ${version.invalid.length ? 'NOT valid (see summary)' : 'OK'}`);

const PASSWORD = demoPassword();
const browser = await loadChromium().launch();
try {
  const tokens = await secLogin(browser, PASSWORD, ['admin', 'censo', 'auditor']);
  const verify = async (c) => {
    const { data } = await http('POST', `${GW}/api/v1/ballot-box/processes/${c.processId}/audit-events/verification`, { token: await tokens.fresh('auditor') });
    return { intact: data.intact, problems: [...new Set(data.problems.map((x) => x.code))] };
  };
  const status = async (c) => (await http('GET', `${GW}/api/v1/processes/${c.processId}`, { token: await tokens.fresh('admin') })).data.status;
  const results = async (c) => http('GET', `${GW}/api/v1/ballot-box/processes/${c.processId}/results`, { token: await tokens.fresh('admin'), ok: [200, 404, 409] });

  // ---------- 1. processes ----------
  const opensAt = Date.now() + OPEN_IN_MS;
  const closesAt = opensAt + OPEN_FOR_MS;
  for (const c of CASES) {
    c.voters = [1, 2, 3].map((n) => ({ fullName: `Votante sintético RNF-13 ${RUN} ${c.key}-${n}`, email: `rnf13-${RUN}-${c.key.toLowerCase()}-${n}@verivoto.test` }));
    const title = { es: `RNF-13 cadena ${c.key} · ejecución ${RUN}`, en: `RNF-13 chain ${c.key} · run ${RUN}` };
    const census = await ensureCensus(await tokens.fresh('censo'), title.es);
    if (!census.frozen) {
      const csv = ['full_name,email,phone,institutional_id,preferred_language',
        ...c.voters.map((v, i) => `${v.fullName},${v.email},,RNF13-${RUN}-${c.key}-${i + 1},es`)].join('\n');
      const form = new FormData();
      form.append('file', new Blob([csv], { type: 'text/csv' }), `rnf13-${RUN}-${c.key}.csv`);
      await http('POST', `${GW}/api/v1/censuses/${census.id}/imports?dryRun=false&discardInvalidLines=false`, { token: await tokens.fresh('censo'), multipart: form });
    }
    const proc = await ensureScheduledProcess(await tokens.fresh('admin'), {
      censusId: census.id, title, description: { es: 'Proceso sintético de la prueba de alteración de la cadena (RNF-13).', en: 'Synthetic chain alteration test process (RNF-13).' },
      opensAt: iso(opensAt), closesAt: iso(closesAt), defaultLanguage: 'es', resultsVisibility: 'CENSUS_ONLY', voterAuthentication: 'EMAIL_CODE',
      ballot: { voteType: 'SINGLE_CHOICE', blankVoteEnabled: true, question: { es: `¿Pregunta de prueba ${c.key}?`, en: `Test question ${c.key}?` },
        options: TEXTS.map((t, i) => ({ position: i + 1, text: { es: t, en: `Option ${i + 1}` } })) },
    });
    if (!['DRAFT', 'SCHEDULED'].includes(proc.status)) throw new Error(`Process «${title.es}» already exists (${proc.status}); use a new RNF13_RUN`);
    c.processId = proc.id;
    result.cases[c.key] = { processId: proc.id, alteration: c.what };
  }
  log(`13 processes scheduled (#${CASES[0].processId}–#${CASES.at(-1).processId}); open at ${iso(opensAt).slice(11, 19)}Z, close at ${iso(closesAt).slice(11, 19)}Z`);
  for (const c of CASES) {
    for (let i = 0; ; i++) {
      if ((await status(c)) === 'OPEN') break;
      if (i > 60) throw new Error(`Process #${c.processId} did not open`);
      await sleep(5000);
    }
  }
  log('all processes OPEN');

  // ---------- 2. three votes per process ----------
  const voters = CASES.flatMap((c) => c.voters.map((v, n) => ({ c, v, n })));
  await pool(voters, 8, async (x) => { x.v.link = await mb.invitation(x.v.email); });
  for (let i = 0; i < 30; i++) { // voter-access can lag behind election-service right after opening
    const s = await http('GET', `${GW}/api/v1/voter-access/links/${voters[0].v.link}`, { ok: [200, 404, 422, 429] });
    if (s.status === 200 && s.data?.status === 'OPEN') break;
    await sleep(2000);
  }
  await pool(voters, 6, async ({ c, v, n }) => {
    const since = await requestCode(v.link);
    const code = await mb.code(v.email, since);
    let access;
    for (let i = 0; i < 6; i++) {
      const res = await http('POST', `${GW}/api/v1/voter-access/links/${v.link}/otp/verify`, { body: { code }, ok: [200, 429] });
      if (res.status === 200) { access = res.data; break; }
      await sleep(10_000);
    }
    if (!access?.votingToken) { result.invalid.push(`${c.key}: voter ${n + 1} got no token`); return; }
    if (!c.ballot) c.ballot = (await http('GET', `${GW}/api/v1/ballot-box/processes/${c.processId}/ballot`, { headers: { 'X-Voting-Token': access.votingToken } })).data;
    const ids = [...c.ballot.options].sort((a, b) => a.position - b.position).map((o) => o.id);
    const selection = n === 2 ? { blank: true } : { optionId: ids[n] };
    const vote = await http('POST', `${GW}/api/v1/ballot-box/processes/${c.processId}/votes`, { body: { votingToken: access.votingToken, selection }, ok: [201, 400, 404, 409, 410, 422, 500, 503] });
    if (vote.status !== 201) result.invalid.push(`${c.key}: voter ${n + 1} vote answered ${vote.status}`);
  });
  log('3 votes per process cast');

  // ---------- 3. baseline, alterations, verification ----------
  for (const c of CASES) {
    const v = await verify(c);
    result.cases[c.key].before = v;
    if (!v.intact) result.invalid.push(`${c.key}: chain not intact before any alteration (${v.problems.join(', ')})`);
  }
  for (const c of CASES.filter((x) => x.sql)) {
    try { psqlExec('pg-ballot', 'ballot_box_db', c.sql(c.processId)); result.cases[c.key].applied = true; }
    catch (e) { result.cases[c.key].applied = false; result.invalid.push(`${c.key}: alteration not applied (${String(e.message).slice(0, 120)})`); }
  }
  if (Date.now() > closesAt - 20_000) result.invalid.push('alterations finished too close to the closing time');
  log('alterations applied');
  for (const c of CASES) {
    result.cases[c.key].after = await verify(c);
    log(`${c.key} (${c.what}): ${result.cases[c.key].after.intact ? 'íntegra' : `ROTA: ${result.cases[c.key].after.problems.join(', ')}`}`);
  }
  const incidents = psqlCounts('pg-ballot', 'ballot_box_db',
    `select process_id, kind, count(*) from incidents where process_id in (${CASES.map((c) => c.processId).join(',')}) group by process_id, kind`);
  for (const c of CASES) result.cases[c.key].chainBrokenIncident = incidents.some(([p, k]) => Number(p) === c.processId && k === 'CHAIN_BROKEN');

  // ---------- 4. closing and tally ----------
  const c0 = CASES[0];
  log(`waiting for the closing time and the tally (until about ${iso(closesAt + TALLY_WAIT_MS + 60_000).slice(11, 19)}Z)…`);
  await sleep(Math.max(0, closesAt - Date.now()));
  for (let i = 0; (await status(c0)) !== 'TALLIED'; i++) {
    if (i > 36) { result.invalid.push('C0 was not tallied within 3 minutes of the closing time'); break; }
    await sleep(5000);
  }
  await sleep(TALLY_WAIT_MS);
  for (const c of CASES) {
    const s = await status(c);
    const r = await results(c);
    Object.assign(result.cases[c.key], { status: s, resultsStatus: r.status });
    if (!['CLOSED', 'TALLIED'].includes(s)) result.invalid.push(`${c.key}: process ${s} after the closing time`);
  }

  // ---------- 5. after the tally: C0 checks, C9, C10, C13 ----------
  const resultCheck = async (c) => {
    const shown = (await results(c)).data;
    const counted = (await http('GET', `${GW}/api/v1/ballot-box/processes/${c.processId}/results/counted-votes`, { token: await tokens.fresh('admin') })).data;
    return resultMatches(counted, shown);
  };
  if (result.cases.C0.status === 'TALLIED') {
    result.cases.C0.afterTally = await verify(c0);
    result.cases.C0.resultMatches = await resultCheck(c0);
    psqlExec('pg-ballot', 'ballot_box_db', `update votes set option_id = ${opt(c0.processId, 2)} where id = (select id from votes where process_id = ${c0.processId} and option_id = ${opt(c0.processId, 1)} limit 1)`);
    result.cases.C9 = { processId: c0.processId, alteration: 'cambiar la opción de un voto tras el escrutinio (sobre C0)', resultMatches: await resultCheck(c0) };
    psqlExec('pg-ballot', 'ballot_box_db', `update ballot_snapshots set final_hash = ${fake} where process_id = ${c0.processId}`);
    result.cases.C10 = { processId: c0.processId, alteration: 'cambiar la huella final guardada tras el escrutinio (sobre C0)', after: await verify(c0) };
  }
  const c13 = CASES.find((c) => c.key === 'C13');
  if (result.cases.C13.status === 'TALLIED') result.cases.C13.resultMatches = await resultCheck(c13);
} finally {
  await browser.close();
}

// ---------- 6. decision ----------
const k = result.cases;
const detected = (key) => k[key].after && !k[key].after.intact && k[key].chainBrokenIncident && k[key].status === 'CLOSED' && k[key].resultsStatus !== 200;
result.criterion = {
  C0: Boolean(k.C0.after?.intact && k.C0.status === 'TALLIED' && k.C0.afterTally?.intact && k.C0.resultMatches && !k.C0.chainBrokenIncident),
  ...Object.fromEntries(DETECT.map((key) => [key, Boolean(detected(key))])),
  C9: k.C9 ? k.C9.resultMatches === false : false,
  C10: k.C10 ? k.C10.after.intact === false : false,
};
result.limitL1 = k.C13 ? { detectedByChain: k.C13.after ? !k.C13.after.intact : null, status: k.C13.status, resultMatches: k.C13.resultMatches ?? null } : null;
result.valid = result.invalid.length === 0;
result.decision = !result.valid ? 'NO VÁLIDA: repetir con un RNF13_RUN nuevo'
  : Object.values(result.criterion).every(Boolean) ? 'PARTE 1 SE CUMPLE'
    : `PARTE 1 NO SE CUMPLE: ${Object.entries(result.criterion).filter(([, v]) => !v).map(([key]) => key).join(', ')}`;
result.finishedAt = new Date().toISOString();
await mb.deleteRead();
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(join(OUT_DIR, `rnf13-cadena-ejecucion-${RUN}.json`), JSON.stringify(result, null, 2), 'utf8');

const line = (key) => { const c = k[key]; return `- ${key} (#${c.processId}) ${c.alteration}: ${c.after ? (c.after.intact ? 'íntegra' : `rota [${c.after.problems.join(', ')}]`) : '—'}`
  + `${c.chainBrokenIncident ? ', incidencia CHAIN_BROKEN' : ''}${c.status ? `, estado ${c.status}, resultado ${c.resultsStatus}` : ''} → ${result.criterion[key] ? 'cumple' : 'NO cumple'}`; };
console.log(`
RNF-13 · parte 1 (cadena) · ejecución ${RUN} · commit ${version.commit}
- C0 (#${k.C0.processId}) control: ${k.C0.after?.intact ? 'íntegra' : 'ROTA'}, estado ${k.C0.status}, resultado recalculado ${k.C0.resultMatches ? 'coincide' : 'NO coincide'} → ${result.criterion.C0 ? 'cumple' : 'NO cumple'}
${DETECT.map(line).join('\n')}
- C9 opción de un voto tras el escrutinio: huella del resultado ${k.C9 ? (k.C9.resultMatches ? 'coincide (NO detectado)' : 'no coincide (detectado)') : '—'} → ${result.criterion.C9 ? 'cumple' : 'NO cumple'}
- C10 huella final tras el escrutinio: ${k.C10 ? (k.C10.after.intact ? 'íntegra (NO detectado)' : `rota [${k.C10.after.problems.join(', ')}]`) : '—'} → ${result.criterion.C10 ? 'cumple' : 'NO cumple'}
- C13 (límite L1, no cuenta): cadena ${result.limitL1?.detectedByChain ? 'rota' : 'íntegra'}, estado ${k.C13.status}, resultado recalculado ${result.limitL1?.resultMatches === null ? '—' : result.limitL1?.resultMatches ? 'coincide' : 'no coincide'}
- Validez: ${result.valid ? 'válida' : `NO válida: ${result.invalid.join('; ')}`}
- DECISIÓN: ${result.decision}
Guardado: docs/evaluation/resultados-rnf13/rnf13-cadena-ejecucion-${RUN}.json`);
