// RNF-14 (access security) · local environment only. Protocol and criterion, fixed before measuring (04/12/2026):
// docs/evaluation/acceso-rnf14.md. HTTPS is out (decision of the author, option B): RNF-14 can be at most
// «evidencia parcial».
//
// Management side, realm «verivoto» of the local Keycloak:
//   K1 password stored as a salted hash (algorithm of the credential, read with the admin API; the salt is never read)
//   K2 password policy: length ≥ 12, not the username, not the email, history
//   K3 brute force: protection on and lock at the 5th failure; checked live with a synthetic account (5 wrong passwords,
//      then the right one must not reach the code step)
//   K4 second factor: email code REQUIRED in the browser flow, no RNF-4 subflow (D-61) and no role RNF4_LOGIN_WITHOUT_CODE;
//      checked live: the right password alone gives no token
//   K5 lifetimes: access token 5 min (also read from a real token), session idle 30 min, session max 8 h
// Voter side: lock after 5 wrong codes, resend wait, single-use code, limit per address and token audience were measured
// before (tests and docs/evaluation); this script does not repeat them.
//
// Usage: $env:DEMO_PASSWORD = <…>; $env:RNF14_RUN = "1"; node scripts/evaluation/rnf14-acceso.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, KC, REALM, GW, APP, log, sleep, http, demoPassword, readInfraEnv, loadChromium, createKeycloakAdmin } from '../demo/lib/common.mjs';
import { checkVersion, checkHealth, secLogin, SEC } from './lib/evaluation.mjs';

const RUN = Number(process.env.RNF14_RUN ?? 1);
if (!Number.isInteger(RUN) || RUN < 1) throw new Error('RNF14_RUN must be 1, 2, 3…');
const OUT = join(ROOT, 'docs', 'evaluation', 'resultados-rnf14');
mkdirSync(OUT, { recursive: true });
const PASSWORD = demoPassword();
const PROBE = { fullName: `Cuenta sintética RNF-14 ${RUN}`, email: `rnf14-${RUN}-${Date.now().toString(36)}@verivoto.test`, role: 'AUDITOR' };
const result = { run: RUN, startedAt: new Date().toISOString(), invalid: [], checks: {} };

result.version = checkVersion();
result.invalid.push(...result.version.invalid);
await checkHealth();

const kc = createKeycloakAdmin(readInfraEnv(), PASSWORD);
let adm = await kc.token();
const { data: realm } = await http('GET', `${KC}/admin/realms/${REALM}`, { token: adm });

// ---------- K2, K3 (configuration), K5 ----------
const policy = realm.passwordPolicy ?? '';
const length = Number((policy.match(/length\((\d+)\)/) ?? [])[1] ?? 0);
result.checks.K2 = { policy, ok: length >= 12 && policy.includes('notUsername') && policy.includes('notEmail') && policy.includes('passwordHistory') };
result.checks.K3config = { bruteForceProtected: realm.bruteForceProtected, failureFactor: realm.failureFactor,
  ok: realm.bruteForceProtected === true && realm.failureFactor === 5 };
result.checks.K5 = { accessTokenLifespan: realm.accessTokenLifespan, ssoSessionIdleTimeout: realm.ssoSessionIdleTimeout,
  ssoSessionMaxLifespan: realm.ssoSessionMaxLifespan,
  ok: realm.accessTokenLifespan === 300 && realm.ssoSessionIdleTimeout === 1800 && realm.ssoSessionMaxLifespan === 28800 };

// ---------- K4 (configuration) ----------
const flowAlias = realm.browserFlow;
const { data: executions } = await http('GET', `${KC}/admin/realms/${REALM}/authentication/flows/${encodeURIComponent(flowAlias)}/executions`, { token: adm });
const otp = executions.filter((e) => e.providerId === 'email-otp-form');
const rnf4Flows = executions.filter((e) => /rnf4/i.test(e.displayName ?? ''));
const rnf4Role = await http('GET', `${KC}/admin/realms/${REALM}/roles/RNF4_LOGIN_WITHOUT_CODE`, { token: adm, ok: [200, 404] });
result.checks.K4config = { browserFlow: flowAlias, otpExecutions: otp.map((e) => ({ requirement: e.requirement, level: e.level })),
  rnf4Subflows: rnf4Flows.map((e) => e.displayName), rnf4RoleExists: rnf4Role.status === 200,
  ok: otp.length === 1 && otp[0].requirement === 'REQUIRED' && rnf4Flows.length === 0 && rnf4Role.status === 404 };

// ---------- live checks with a synthetic account ----------
const browser = await loadChromium().launch();
try {
  const tokens = await secLogin(browser, PASSWORD, ['admin']);
  await http('POST', `${GW}/api/v1/organizations/${SEC.org.id}/users`, { token: tokens.superadmin, body: PROBE });
  await kc.setPassword(adm, PROBE.email);
  const probe = await kc.user(adm, PROBE.email);

  // K1: algorithm of the stored credential (credentialData; the secret part with the hash and the salt is not returned)
  const { data: creds } = await http('GET', `${KC}/admin/realms/${REALM}/users/${probe.id}/credentials`, { token: adm });
  const password = creds.find((c) => c.type === 'password');
  const data = password?.credentialData ? JSON.parse(password.credentialData) : {};
  result.checks.K1 = { algorithm: data.algorithm ?? null, hashIterations: data.hashIterations ?? null,
    ok: /pbkdf2|argon2|bcrypt/i.test(data.algorithm ?? '') };

  /** One login attempt in the real login page; returns 'code' if it reaches the email code step, 'refused' otherwise. */
  async function attempt(secret) {
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await page.goto(`${APP}/admin`);
      await page.waitForSelector('#username', { timeout: 30_000 });
      await page.fill('#username', PROBE.email);
      await page.fill('#password', secret);
      await page.click('#kc-login');
      for (let i = 0; i < 20; i++) {
        await sleep(500);
        const code = page.locator('input[autocomplete="one-time-code"]:visible, input[inputmode="numeric"]:visible, input[type="text"]:visible:not(#username)').first();
        if (await code.count()) return 'code';
        if (await page.locator('#password:visible').count() && i > 4) return 'refused';
      }
      return 'refused';
    } finally { await context.close(); }
  }

  // K4 live: the right password reaches the code step and gives no session without it
  result.checks.K4live = { rightPassword: await attempt(PASSWORD) };
  result.checks.K4live.ok = result.checks.K4live.rightPassword === 'code';

  // K3 live: 5 wrong passwords, then the right one must be refused (temporarily locked)
  const wrong = [];
  for (let i = 0; i < 5; i++) wrong.push(await attempt(`incorrecta-${i}-${Date.now()}`));
  const afterLock = await attempt(PASSWORD);
  // The admin-cli token of the master realm lives 60 s; the six login attempts take longer (06/12/2026: 401)
  adm = await kc.token();
  const { data: status } = await http('GET', `${KC}/admin/realms/${REALM}/attack-detection/brute-force/users/${probe.id}`, { token: adm });
  result.checks.K3live = { wrongAttempts: wrong, rightAfterFive: afterLock, lockedByKeycloak: status?.disabled ?? null,
    numFailures: status?.numFailures ?? null, ok: wrong.every((w) => w === 'refused') && afterLock === 'refused' };

  // K5 live: lifetime of a real access token
  const jwt = JSON.parse(Buffer.from(tokens.admin.split('.')[1], 'base64url').toString());
  result.checks.K5.realTokenSeconds = jwt.exp - jwt.iat;
  result.checks.K5.ok = result.checks.K5.ok && jwt.exp - jwt.iat === 300;

  // Clean up: unlock and disable the probe account (it stays only as a disabled synthetic account)
  await http('DELETE', `${KC}/admin/realms/${REALM}/attack-detection/brute-force/users/${probe.id}`, { token: adm, ok: [200, 204] });
  await http('PUT', `${KC}/admin/realms/${REALM}/users/${probe.id}`, { token: adm, body: { enabled: false } });
} finally {
  await browser.close();
}

// ---------- decision (acceso-rnf14.md, section 2) ----------
const all = ['K1', 'K2', 'K3config', 'K3live', 'K4config', 'K4live', 'K5'].map((k) => result.checks[k]?.ok === true);
result.decision = result.invalid.length ? 'NO VÁLIDA (repetir)'
  : all.every(Boolean) ? 'EVIDENCIA PARCIAL (todos los controles salvo HTTPS se cumplen)' : 'NO SE CUMPLE';
result.finishedAt = new Date().toISOString();
const file = join(OUT, `ejecucion-${RUN}.json`);
writeFileSync(file, JSON.stringify(result, null, 2));
log(`${result.decision} · ${file}`);
