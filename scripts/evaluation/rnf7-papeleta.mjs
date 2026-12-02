// RNF-7 (error prevention when voting) · local environment only. Protocol, acceptance criterion and conditions:
// docs/evaluation/papeleta-rnf7.md (fixed on 01/12/2026, before measuring).
//
// Four synthetic processes, one per ballot: SINGLE_CHOICE with and without blank vote, YES_NO_ABSTAIN with and
// without blank vote. In each one:
//   - API voter: invalid selections that the interface does not allow (none, both, blank=false, unknown option, an
//     option of another process, blank when not allowed) must get 400 and must not spend the token, which then votes;
//   - interface (Chromium, 360×640 and 1280×800, Spanish): (a) continue without a choice shows the error on the same
//     screen; (b) the review shows the exact choice and asks for confirmation; (c) «Cambiar mi selección» keeps the
//     previous choice and lets the voter pick another; (d) only «Confirmar y votar» sends one POST …/votes, with the
//     reviewed selection. No POST …/votes in a, b or c.
// Then COUNTABLE votes per process (aggregated, pg-ballot) must be 3.
//
// Vote secrecy: synthetic voters only; it never prints or stores tokens, codes, links or receipts, and the result
// file says only whether each step passed.
//
// Usage, from the repository root, with the stack started by `scripts\dev\start-services.ps1 -Build` and the
// frontend with `npm start` (http://localhost:4200):
//   $env:DEMO_PASSWORD = <password of the management accounts, 12+ characters>
//   $env:RNF7_RUN = "1"       # a new number for every run: each run needs new processes
//   node scripts/evaluation/rnf7-papeleta.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, GW, APP, log, sleep, iso, http, demoPassword, loadChromium, ensureCensus, ensureScheduledProcess, waitStatus } from '../demo/lib/common.mjs';
import { checkVersion, checkHealth, mailbox, requestCode, secLogin, psqlCounts } from './lib/evaluation.mjs';

const RUN = Number(process.env.RNF7_RUN ?? 1);
if (!Number.isInteger(RUN) || RUN < 1) throw new Error('RNF7_RUN must be 1, 2, 3…');
const OPEN_MINUTES = 2;
const OUT_DIR = join(ROOT, 'docs', 'evaluation', 'resultados-rnf7');
mkdirSync(OUT_DIR, { recursive: true });
const VIEWPORTS = [{ name: '360', width: 360, height: 640 }, { name: '1280', width: 1280, height: 800 }];
const BALLOTS = [
  { key: 'unica-blanco', voteType: 'SINGLE_CHOICE', blank: true },
  { key: 'unica-sin-blanco', voteType: 'SINGLE_CHOICE', blank: false },
  { key: 'sino-blanco', voteType: 'YES_NO_ABSTAIN', blank: true },
  { key: 'sino-sin-blanco', voteType: 'YES_NO_ABSTAIN', blank: false },
];
const SINGLE_OPTIONS = [
  { position: 1, text: { es: 'Opción Alfa', en: 'Option Alpha' } },
  { position: 2, text: { es: 'Opción Beta', en: 'Option Beta' } },
  { position: 3, text: { es: 'Opción Gamma', en: 'Option Gamma' } },
];
const result = { run: RUN, startedAt: new Date().toISOString(), invalid: [], ballots: {} };
const mb = mailbox();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------- 0. version (backend and frontend sources) ----------
const version = checkVersion(['backend', 'frontend/src']);
result.version = { commit: version.commit, services: version.services };
result.invalid.push(...version.invalid);
await checkHealth();
await http('GET', APP, { ok: [200] }).catch(() => { throw new Error(`The frontend does not answer at ${APP}: start it with npm start`); });
log(`commit ${version.commit}; version check: ${version.invalid.length ? 'NOT valid (see summary)' : 'OK'}`);

// ---------- 1. censuses and processes ----------
const PASSWORD = demoPassword();
const browser = await loadChromium().launch();
let tokens;
try {
  tokens = await secLogin(browser, PASSWORD, ['admin', 'censo']);
  for (const b of BALLOTS) {
    const voters = ['api', ...VIEWPORTS.map((v) => v.name)].map((who) => ({ who,
      fullName: `Votante sintético RNF-7 ${RUN} ${b.key} ${who}`, email: `rnf7-${RUN}-${b.key}-${who}@verivoto.test` }));
    const title = { es: `RNF-7 papeleta ${b.key} · ejecución ${RUN}`, en: `RNF-7 ballot ${b.key} · run ${RUN}` };
    const census = await ensureCensus(tokens.censo, title.es);
    if (!census.frozen) {
      const csv = ['full_name,email,phone,institutional_id,preferred_language',
        ...voters.map((v, i) => `${v.fullName},${v.email},,RNF7-${RUN}-${b.key}-${i + 1},es`)].join('\n');
      const form = new FormData();
      form.append('file', new Blob([csv], { type: 'text/csv' }), `rnf7-${RUN}-${b.key}.csv`);
      await http('POST', `${GW}/api/v1/censuses/${census.id}/imports?dryRun=false&discardInvalidLines=false`, { token: tokens.censo, multipart: form });
    }
    const options = b.voteType === 'SINGLE_CHOICE' ? SINGLE_OPTIONS
      : [{ position: 1, text: { es: 'Sí', en: 'Yes' } }, { position: 2, text: { es: 'No', en: 'No' } }, { position: 3, text: { es: 'Abstención', en: 'Abstain' } }];
    const proc = await ensureScheduledProcess(tokens.admin, {
      censusId: census.id, title, description: { es: 'Proceso sintético de la prueba de la papeleta (RNF-7).', en: 'Synthetic ballot test process (RNF-7).' },
      opensAt: iso(Date.now() + OPEN_MINUTES * 60_000), closesAt: iso(Date.now() + 86_400_000), defaultLanguage: 'es',
      resultsVisibility: 'CENSUS_ONLY', voterAuthentication: 'EMAIL_CODE',
      ballot: { voteType: b.voteType, blankVoteEnabled: b.blank, question: { es: `¿Pregunta de prueba (${b.key})?`, en: `Test question (${b.key})?` }, options },
    });
    if (!['DRAFT', 'SCHEDULED'].includes(proc.status)) throw new Error(`Process «${title.es}» already exists (${proc.status}); use a new RNF7_RUN`);
    b.processId = proc.id; b.voters = voters;
    result.ballots[b.key] = { processId: proc.id, voteType: b.voteType, blankVoteEnabled: b.blank };
  }
  for (const b of BALLOTS) {
    const opened = await waitStatus(tokens.admin, b.processId, ['OPEN', 'CLOSED', 'TALLIED', 'ARCHIVED'], OPEN_MINUTES + 3);
    if (opened.status !== 'OPEN') throw new Error(`Process #${b.processId} is ${opened.status}, not OPEN`);
  }
  log(`processes OPEN: ${BALLOTS.map((b) => `#${b.processId} ${b.key}`).join(', ')}`);

  // ---------- 2. API voter of every ballot: token and options ----------
  for (const b of BALLOTS) {
    for (const v of b.voters) v.link = await mb.invitation(v.email);
    const api = b.voters[0];
    for (let i = 0; i < 30; i++) { // voter-access can lag behind election-service right after opening
      const s = await http('GET', `${GW}/api/v1/voter-access/links/${api.link}`, { ok: [200, 404, 422] });
      if (s.status === 200 && s.data?.status === 'OPEN') break;
      await sleep(2000);
    }
    const since = await requestCode(api.link);
    const code = await mb.code(api.email, since);
    const { data } = await http('POST', `${GW}/api/v1/voter-access/links/${api.link}/otp/verify`, { body: { code } });
    if (!data.votingToken) { result.invalid.push(`${b.key}: the API voter got no token (already voted?)`); continue; }
    api.token = data.votingToken;
    b.ballot = (await http('GET', `${GW}/api/v1/ballot-box/processes/${b.processId}/ballot`, { headers: { 'X-Voting-Token': api.token } })).data;
  }

  // ---------- 3. invalid selections through the API ----------
  for (const [i, b] of BALLOTS.entries()) {
    const api = b.voters[0];
    if (!api.token) continue;
    const own = b.ballot.options.map((o) => o.id);
    const foreign = BALLOTS[(i + 1) % BALLOTS.length].ballot?.options[0]?.id;
    const cases = [
      ['sin selección', { votingToken: api.token }],
      ['selección vacía', { votingToken: api.token, selection: {} }],
      ['opción y blanco', { votingToken: api.token, selection: { optionId: own[0], blank: true } }],
      ['blank=false', { votingToken: api.token, selection: { blank: false } }],
      ['opción inexistente', { votingToken: api.token, selection: { optionId: 999_999_999 } }],
      ['opción de otro proceso', { votingToken: api.token, selection: { optionId: foreign } }],
      ...(b.blank ? [] : [['blanco no permitido', { votingToken: api.token, selection: { blank: true } }]]),
    ];
    const answers = [];
    for (const [name, body] of cases) {
      const res = await http('POST', `${GW}/api/v1/ballot-box/processes/${b.processId}/votes`, { body, ok: [100, 200, 201, 400, 404, 409, 410, 422, 500, 503] });
      answers.push({ case: name, status: res.status, ok: res.status === 400 });
    }
    const valid = await http('POST', `${GW}/api/v1/ballot-box/processes/${b.processId}/votes`,
      { body: { votingToken: api.token, selection: { optionId: own[0] } }, ok: [201, 400, 404, 409, 410, 422, 500, 503] });
    result.ballots[b.key].api = { invalid: answers, validAfterwards: valid.status,
      ok: answers.every((a) => a.ok) && valid.status === 201 };
    log(`${b.key} · API: ${answers.map((a) => `${a.case} ${a.status}`).join(', ')}; después, voto válido ${valid.status} → ${result.ballots[b.key].api.ok ? 'OK' : 'FAIL'}`);
  }

  // ---------- 4. interface ----------
  for (const b of BALLOTS) {
    if (!b.ballot) continue;
    const texts = b.ballot.options.map((o) => o.text?.es ?? Object.values(o.text ?? {})[0]);
    const ids = b.ballot.options.map((o) => o.id);
    result.ballots[b.key].ui = [];
    for (const [k, vp] of VIEWPORTS.entries()) {
      const voter = b.voters[1 + k];
      // 360: first option, then blank (or the last option); 1280: second option, then the first
      const first = k === 0 ? 0 : 1;
      const second = k === 0 ? (b.blank ? 'blank' : texts.length - 1) : 0;
      const label = (c) => (c === 'blank' ? 'Voto en blanco' : texts[c]);
      const expected = second === 'blank' ? { blank: true } : { optionId: ids[second] };
      const steps = { a: false, b: false, c: false, d: false };
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, locale: 'es-ES' });
      const page = await context.newPage();
      const posts = [];
      page.on('request', (r) => { if (r.method() === 'POST' && /\/ballot-box\/processes\/\d+\/votes$/.test(r.url())) posts.push(r.postDataJSON()?.selection ?? null); });
      const pick = async (c) => {
        const radio = c === 'blank' ? page.locator('ion-item.option.blank ion-radio')
          : page.locator('ion-item.option:not(.blank) ion-radio').filter({ hasText: new RegExp(`^\\s*${esc(texts[c])}\\s*$`) });
        await radio.click();
      };
      const reviewed = async () => (await page.locator('app-review-step p.selected').innerText()).trim();
      try {
        await page.goto(`${APP}/votar/${voter.link}`);
        await page.getByRole('button', { name: /empezar/i }).waitFor({ timeout: 30_000 });
        const since = Date.now();
        await page.getByRole('button', { name: /empezar/i }).click();
        await page.locator('ion-input-otp').waitFor({ timeout: 30_000 });
        const code = await mb.code(voter.email, since);
        await page.locator('ion-input-otp input').first().click();
        await page.keyboard.type(code);
        await page.locator('ion-radio-group, app-error-state').first().waitFor({ timeout: 30_000 });
        if (await page.locator('app-error-state').isVisible()) throw new Error('the voter cannot vote (already voted or locked)');

        // a · continue without a choice
        await page.getByRole('button', { name: /revisar mi voto/i }).click();
        const error = page.locator('#ballot-error[role="alert"]');
        await error.waitFor({ timeout: 5000 });
        steps.a = (await error.innerText()).includes('Todavía no has elegido una opción')
          && await page.locator('app-review-step').count() === 0 && posts.length === 0;

        // b · choose and review
        await pick(first);
        await page.getByRole('button', { name: /revisar mi voto/i }).click();
        await page.locator('app-review-step').waitFor({ timeout: 5000 });
        steps.b = (await reviewed()) === label(first)
          && (await page.locator('app-review-step').innerText()).includes('Aún no has votado')
          && await page.getByRole('button', { name: /cambiar mi selección/i }).isVisible()
          && await page.getByRole('button', { name: /confirmar y votar/i }).isVisible()
          && posts.length === 0;

        // c · change the choice
        await page.getByRole('button', { name: /cambiar mi selección/i }).click();
        await page.locator('ion-radio-group').waitFor({ timeout: 5000 });
        const kept = (await page.locator('ion-item.option.selected').innerText()).trim().startsWith(label(first));
        await pick(second);
        await page.getByRole('button', { name: /revisar mi voto/i }).click();
        await page.locator('app-review-step').waitFor({ timeout: 5000 });
        steps.c = kept && (await reviewed()) === label(second) && posts.length === 0
          && (second !== 'blank' || await page.locator('app-review-step p.blank-help').isVisible());

        // d · confirm
        await page.getByRole('button', { name: /confirmar y votar/i }).click();
        await page.locator('app-receipt-step').waitFor({ timeout: 30_000 });
        await sleep(500);
        steps.d = posts.length === 1 && JSON.stringify(posts[0]) === JSON.stringify(expected)
          && (await page.locator('app-receipt-step').innerText()).includes('Voto registrado');
      } catch (e) {
        steps.error = String(e.message ?? e).slice(0, 200);
      }
      const ok = steps.a && steps.b && steps.c && steps.d;
      if (!ok) await page.screenshot({ path: join(OUT_DIR, `rnf7-ejecucion-${RUN}-${b.key}-${vp.name}.png`), fullPage: true }).catch(() => {});
      await context.close();
      result.ballots[b.key].ui.push({ viewport: vp.name, ...steps, posts: posts.length, ok });
      log(`${b.key} · ${vp.name}: a ${steps.a ? 'OK' : 'FAIL'} · b ${steps.b ? 'OK' : 'FAIL'} · c ${steps.c ? 'OK' : 'FAIL'} · d ${steps.d ? 'OK' : 'FAIL'}${steps.error ? ` (${steps.error})` : ''}`);
    }
  }
} finally {
  await browser.close();
}

// ---------- 5. counts ----------
const ids = BALLOTS.map((b) => b.processId).filter(Boolean);
const rows = psqlCounts('pg-ballot', 'ballot_box_db', `select process_id, status, count(*) from votes where process_id in (${ids.join(',')}) group by process_id, status`);
for (const b of BALLOTS) {
  const r = result.ballots[b.key];
  r.countable = Number(rows.find(([p, s]) => Number(p) === b.processId && s === 'COUNTABLE')?.[2] ?? 0);
  r.other = rows.filter(([p, s]) => Number(p) === b.processId && s !== 'COUNTABLE').reduce((n, x) => n + Number(x[2]), 0);
  r.countsOk = r.countable === 3 && r.other === 0;
}
await mb.deleteRead();

const all = Object.values(result.ballots);
result.criterion = {
  ui: all.every((r) => r.ui?.length === VIEWPORTS.length && r.ui.every((u) => u.ok)),
  api: all.every((r) => r.api?.ok),
  counts: all.every((r) => r.countsOk),
};
result.rejected = all.some((r) => r.countable > 3 || r.other > 0 || r.ui?.some((u) => u.posts > 1)
  || r.api?.invalid?.some((a) => a.status === 201));
result.valid = result.invalid.length === 0;
result.decision = !result.valid ? 'NO VÁLIDA: repetir con un RNF7_RUN nuevo'
  : Object.values(result.criterion).every(Boolean) ? 'ACEPTADO' : result.rejected ? 'RECHAZADO' : 'NO SE CUMPLE (ver detalle)';
result.finishedAt = new Date().toISOString();
writeFileSync(join(OUT_DIR, `rnf7-ejecucion-${RUN}.json`), JSON.stringify(result, null, 2), 'utf8');

console.log(`
RNF-7 · ejecución ${RUN} · commit ${version.commit}
${BALLOTS.map((b) => { const r = result.ballots[b.key]; return `- ${b.key} (#${r.processId}): interfaz ${r.ui?.map((u) => `${u.viewport} ${u.ok ? 'cumple' : 'NO'}`).join(', ') ?? '—'} · API ${r.api?.ok ? 'cumple' : 'NO'} · COUNTABLE ${r.countable} (otros ${r.other})`; }).join('\n')}
- Interfaz (a, b, c, d en 8 recorridos): ${result.criterion.ui ? 'cumple' : 'NO cumple'} · API: ${result.criterion.api ? 'cumple' : 'NO cumple'} · recuentos: ${result.criterion.counts ? 'cumple' : 'NO cumple'}
- Validez: ${result.valid ? 'válida' : `NO válida: ${result.invalid.join('; ')}`}
- DECISIÓN: ${result.decision}
Guardado: docs/evaluation/resultados-rnf7/rnf7-ejecucion-${RUN}.json`);
