// Prueba de punta a punta de la interfaz, contra el sistema real en local (reunión con el tutor del 04/12/2026:
// «una prueba con Selenium, Cypress o similar, con script y documentada paso a paso en la memoria»).
// Playwright (Chromium) recorre las pantallas como lo haría una persona; no llama a la API en ningún paso (los
// correos se leen en Mailpit). Datos sintéticos (@ual.test, demo UAL de seed-ual.mjs).
//
//   $env:DEMO_PASSWORD = '<la de la demo>'; node scripts/evaluation/e2e-flujo-completo.mjs
//
// Requisitos: stack local arrancado (start-services.ps1 con -Build tras cualquier cambio), consola en
// http://localhost:4200 (npm start) y la demo UAL cargada (reset-demo.ps1 o seed-ual.mjs). Modo local, no remoto: los
// correos se leen en Mailpit. Dura unos 15 minutos: espera la apertura (3 min) y el escrutinio tras el cierre.
// Resultado: docs/evaluation/resultados-e2e/<fecha>-<commit>.json (un registro por paso, con OK/FALLO y el tiempo) y
// capturas en .local/e2e/<fecha>/. Se para en el primer paso que falla y lo deja escrito.
// Secreto del voto: las capturas son de pantallas propias de votantes sintéticos; no se anota qué opción se elige.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP, ROOT, demoPassword, loadChromium, log, sixDigits, sleep, waitMail, mails } from '../demo/lib/common.mjs';
import { checkVersion, checkHealth } from './lib/evaluation.mjs';

const PASSWORD = demoPassword();
const ADMIN = process.env.E2E_ADMIN ?? 'admin@ual.test';
const STAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const TAG = Date.now().toString(36);
const VOTERS = [1, 2].map((n) => ({ email: `e2e.${TAG}.votante${n}@ual.test`, name: `Persona E2E ${n}` }));
const OUTSIDER = `e2e.${TAG}.fuera@ual.test`;
const TITLE = `Prueba E2E ${TAG}`;
const OPEN_IN_MIN = 3;
const OPEN_FOR_MIN = 6;
const SHOTS = join(ROOT, '.local', 'e2e', STAMP);
mkdirSync(SHOTS, { recursive: true });
const RESULTS = join(ROOT, 'docs', 'evaluation', 'resultados-e2e');
mkdirSync(RESULTS, { recursive: true });

// The five services must answer before anything else (06/12/2026: run 1 reached step 4 with the services stopped)
try { await checkHealth(); } catch (error) {
  console.error(`The services are not running (${error.message}). Start them first: .\\scripts\\dev\\start-services.ps1 -Build`);
  process.exit(2);
}
const version = checkVersion(['backend', 'frontend/src']);
const steps = [];
let failed = null;
const onScreen = {}; // pages to capture when a step fails
async function step(id, what, work) {
  if (failed) return;
  const t0 = Date.now();
  try {
    const detail = await work();
    steps.push({ id, what, result: 'OK', ms: Date.now() - t0, ...(detail ? { detail } : {}) });
    log(`${id} OK · ${what}`);
  } catch (error) {
    failed = id;
    steps.push({ id, what, result: 'FALLO', ms: Date.now() - t0, error: String(error.message ?? error).slice(0, 400) });
    for (const [name, p] of Object.entries(onScreen)) await p?.screenshot({ path: join(SHOTS, `${id}-fallo-${name}.png`) }).catch(() => {});
    log(`${id} FALLO · ${what}: ${error.message}`);
  }
}
const pad = (n) => String(n).padStart(2, '0');
const localInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const linkIn = (text) => text.match(/\/votar\/([A-Za-z0-9_-]{64})/)?.[1];

const browser = await loadChromium().launch();
const admin = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'es-ES', acceptDownloads: true });
const page = await admin.newPage();
onScreen.consola = page;
const shot = (p, name) => p.screenshot({ path: join(SHOTS, `${name}.png`) });
const phone = () => browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'es-ES', acceptDownloads: true });
let processId, shareUrl, oldLink, newLink, receipt, firstCode, codeAt = 0;
const opensAt = new Date(Date.now() + OPEN_IN_MIN * 60_000);
const closesAt = new Date(opensAt.getTime() + OPEN_FOR_MIN * 60_000);

try {
  await step('E01', 'Iniciar sesión en la consola (contraseña y código de Mailpit)', async () => {
    await page.goto(`${APP}/admin`);
    await page.waitForSelector('#username', { timeout: 30_000 });
    await page.fill('#username', ADMIN);
    await page.fill('#password', PASSWORD);
    const since = Date.now();
    await page.click('#kc-login');
    const otp = page.locator('input[type="text"]:visible, input[inputmode="numeric"]:visible, input[autocomplete="one-time-code"]:visible').first();
    await otp.waitFor({ timeout: 30_000 });
    await otp.fill(await waitMail(ADMIN, since, (t) => sixDigits(t), 'login code'));
    const submit = page.locator('#kc-login:visible, button[type="submit"]:visible, input[type="submit"]:visible').first();
    if (await submit.count()) await submit.click(); else await otp.press('Enter');
    await page.waitForSelector('app-admin-page', { timeout: 30_000 });
    await shot(page, '01-inicio');
  });

  await step('E02', 'Crear proceso, paso 1: título y visibilidad del resultado', async () => {
    await page.goto(`${APP}/admin/procesos/nuevo`);
    await page.waitForSelector('app-admin-page ion-input input', { timeout: 30_000 });
    await page.locator('app-admin-page ion-input input').first().fill(TITLE);
    await page.getByText(/Resultado solo para las personas del censo/).click();
    await shot(page, '02-datos');
    await page.getByRole('button', { name: /^Siguiente/ }).click();
  });

  await step('E03', `Paso 2: calendario (abre en ${OPEN_IN_MIN} min, cierra ${OPEN_FOR_MIN} min después)`, async () => {
    const dates = page.locator('input[type="datetime-local"]');
    await dates.first().waitFor({ timeout: 15_000 });
    await dates.nth(0).fill(localInput(opensAt));
    await dates.nth(1).fill(localInput(closesAt));
    await page.getByRole('button', { name: /^Siguiente/ }).click();
  });

  await step('E04', 'Paso 3: censo nuevo escrito como lista «correo, nombre» (IMP-87); primero con errores', async () => {
    await page.getByRole('button', { name: /O escribe aquí la lista de personas/ }).click();
    // IMP-92: the rows come first; the text box is behind «Pegar una lista»
    await page.getByRole('button', { name: /Pegar una lista/ }).click();
    const area = page.locator('app-census-list ion-textarea textarea');
    await area.fill(`sin-coma\n${VOTERS[0].email}, ${VOTERS[0].name}\n${VOTERS[0].email}, repetida`);
    await page.getByRole('button', { name: /Crear el censo con esta lista/ }).click();
    await page.getByText(/Línea 1: falta la coma/).waitFor({ timeout: 10_000 });
    await page.getByText(/Línea 3: este correo ya está en la lista/).waitFor({ timeout: 10_000 });
    await shot(page, '04-lista-errores');
    await area.fill(VOTERS.map((v) => `${v.email}, ${v.name}`).join('\n'));
    await page.getByRole('button', { name: /Crear el censo con esta lista/ }).click();
    await page.getByText(new RegExp(`${TITLE} · lista`)).first().waitFor({ timeout: 15_000 });
    await shot(page, '04-lista-creada');
    await page.getByRole('button', { name: /^Siguiente/ }).click();
  });

  await step('E05', 'Paso 4: papeleta de opción única con dos opciones y crear el proceso', async () => {
    const inputs = page.locator('app-admin-page ion-input input');
    await inputs.first().waitFor({ timeout: 15_000 });
    await inputs.nth(0).fill('¿Qué opción prefieres? (prueba E2E)');
    await inputs.nth(1).fill('Opción A');
    await inputs.nth(2).fill('Opción B');
    await page.getByRole('button', { name: /^Crear proceso/ }).click();
    await page.getByText(/Proceso creado correctamente/).waitFor({ timeout: 20_000 });
    await shot(page, '05-creado');
    // An ion-button with routerLink is rendered as a link, not a button (run 2, 06/12/2026)
    await page.locator('ion-button', { hasText: /Ver proceso/ }).click();
    await page.waitForURL(/\/admin\/procesos\/\d+$/, { timeout: 15_000 });
    processId = Number(page.url().match(/procesos\/(\d+)$/)[1]);
    return { processId };
  });

  await step('E06', 'Programar el proceso (confirmación) y comprobar que llegan las invitaciones', async () => {
    const since = Date.now();
    await page.getByRole('button', { name: /^Programar$/ }).first().click();
    await page.locator('ion-alert button', { hasText: /^Programar$/ }).click();
    await page.getByText(/Programado/).first().waitFor({ timeout: 20_000 });
    await shot(page, '06-programado');
    oldLink = await waitMail(VOTERS[0].email, since, (t) => linkIn(t), 'invitation');
  });

  await step('E07', 'Compartir la votación: obtener el enlace general (IMP-91)', async () => {
    await page.getByRole('button', { name: /Obtener el enlace para compartir/ }).click();
    const link = page.locator('app-share-link-panel .url a');
    await link.waitFor({ timeout: 15_000 });
    shareUrl = await link.innerText();
    if (!/\/votar\/p\/[A-Za-z0-9_-]{22}$/.test(shareUrl)) throw new Error(`unexpected share link: ${shareUrl}`);
    await shot(page, '07-compartir');
  });

  const voter = await phone();
  const mobile = await voter.newPage();
  onScreen.movil = mobile;
  await step('E08', 'Enlace general: pedir el enlace con un correo del censo', async () => {
    const since = Date.now();
    await mobile.goto(shareUrl);
    await mobile.locator('ion-input input').fill(VOTERS[0].email);
    await mobile.getByRole('button', { name: /Enviarme mi enlace/ }).click();
    await mobile.getByText(/Revisa tu correo/).waitFor({ timeout: 15_000 });
    await shot(mobile, '08-pedir-enlace');
    // Only a link different from the invitation's: Mailpit's 2 s tolerance can return the invitation itself, and the
    // requested email is sent a few seconds later by the scheduler (run 3, 06/12/2026). If no new link ever arrives,
    // waitMail fails with «Mail not received (requested link)», which is the real failure to detect.
    newLink = await waitMail(VOTERS[0].email, since, (t) => { const l = linkIn(t); return l && l !== oldLink ? l : null; },
      'requested link');
  });

  await step('E09', 'El enlace de la invitación anterior ya no vale', async () => {
    await mobile.goto(`${APP}/votar/${oldLink}`);
    await mobile.getByText(/Este enlace no es válido/).waitFor({ timeout: 15_000 });
  });

  await step('E10', 'Enlace general con un correo fuera del censo: mismo mensaje y ningún correo', async () => {
    const since = Date.now();
    await mobile.goto(shareUrl);
    await mobile.locator('ion-input input').fill(OUTSIDER);
    await mobile.getByRole('button', { name: /Enviarme mi enlace/ }).click();
    await mobile.getByText(/Revisa tu correo/).waitFor({ timeout: 15_000 });
    await sleep(30_000);
    if ((await mails(OUTSIDER, since)).length) throw new Error('an email reached an address outside the roll');
  });

  await step('E11', 'Esperar la apertura y votar desde el móvil (código, papeleta, revisar, confirmar)', async () => {
    while (Date.now() < opensAt.getTime() + 20_000) await sleep(5_000);
    // The opening reaches voter-access when the lifecycle task of election-service runs (once a minute) and its outbox
    // is delivered: up to about a minute after the opening time (08/12/2026: 23 s, run failed at +20 s). Reload until
    // «Empezar» appears, for at most 2 minutes.
    await mobile.goto(`${APP}/votar/${newLink}`);
    const openDeadline = Date.now() + 120_000;
    for (;;) {
      try {
        await mobile.getByRole('button', { name: /^Empezar/ }).waitFor({ timeout: 8_000 });
        break;
      } catch {
        if (Date.now() > openDeadline) throw new Error('the process was still not open 2 min after its opening time');
        await mobile.reload();
      }
    }
    const since = Date.now();
    await mobile.getByRole('button', { name: /^Empezar/ }).click();
    const code = await waitMail(VOTERS[0].email, since, (t) => !linkIn(t) && sixDigits(t), 'voter code');
    firstCode = code;
    codeAt = Date.now();
    await mobile.locator('ion-input-otp input').first().click();
    await mobile.keyboard.type(code);
    await mobile.locator('ion-radio').first().click({ timeout: 30_000 });
    await mobile.getByRole('button', { name: /Revisar mi voto/ }).click();
    await shot(mobile, '11-revisar');
    await mobile.getByRole('button', { name: /Confirmar y votar/ }).click();
    await mobile.getByText(/Voto registrado/).waitFor({ timeout: 20_000 });
    receipt = (await mobile.locator('app-receipt-step .code').innerText()).trim();
    if (!/^[0-9a-f]{64}$/.test(receipt)) throw new Error('no receipt code on screen');
    await shot(mobile, '11-recibo');
  });

  await step('E12', 'Descargar el comprobante en PDF (IMP-89)', async () => {
    const [download] = await Promise.all([mobile.waitForEvent('download', { timeout: 20_000 }),
      mobile.getByRole('button', { name: /Descargar comprobante/ }).click()]);
    const path = join(SHOTS, download.suggestedFilename());
    await download.saveAs(path);
    if (!download.suggestedFilename().endsWith('.pdf')) throw new Error(`unexpected file ${download.suggestedFilename()}`);
    return { file: download.suggestedFilename() };
  });

  await step('E12b', 'Enlace general con la votación abierta: código en la misma pantalla, sin enlace personal (IMP-93)', async () => {
    // Second person of the list: reaches the ballot with one email and does not vote (the result keeps one vote).
    const since = Date.now();
    await mobile.goto(shareUrl);
    await mobile.locator('ion-input input').fill(VOTERS[1].email);
    await mobile.getByRole('button', { name: /Enviarme el código/ }).click();
    const code = await waitMail(VOTERS[1].email, since, (t) => !linkIn(t) && sixDigits(t), 'code from the general link');
    await mobile.locator('ion-input-otp input').first().click();
    await mobile.keyboard.type(code);
    await mobile.locator('ion-radio').first().waitFor({ timeout: 30_000 });
    await shot(mobile, '12b-codigo-enlace-general');
    // Outside the roll: the same code screen, and any code gets the same answer (nothing says who is in the roll)
    await mobile.goto(shareUrl);
    await mobile.locator('ion-input input').fill(OUTSIDER);
    await mobile.getByRole('button', { name: /Enviarme el código/ }).click();
    await mobile.locator('ion-input-otp input').first().click();
    await mobile.keyboard.type('000000');
    await mobile.getByText(/no es correcto o ha caducado/).waitFor({ timeout: 15_000 });
  });

  await step('E13', 'Volver a abrir el enlace: «Ya has votado» con salida «Comprobar mi recibo» (IMP-90)', async () => {
    // A new code can be asked for 60 s after the previous one (D-31); only a code different from E11's is taken
    // (run 4, 06/12/2026: the step began 15 s after voting)
    while (Date.now() < codeAt + 65_000) await sleep(1_000);
    await mobile.goto(`${APP}/votar/${newLink}`);
    const since = Date.now();
    const start = mobile.getByRole('button', { name: /^Empezar/ });
    await start.waitFor({ timeout: 15_000 }).catch(() => {});
    if (await start.count()) {
      await start.click();
      const code = await waitMail(VOTERS[0].email, since, (t) => { const c = !linkIn(t) && sixDigits(t); return c && c !== firstCode ? c : null; },
        'voter code');
      await mobile.locator('ion-input-otp input').first().click();
      await mobile.keyboard.type(code);
    }
    await mobile.getByText(/Ya has votado/).waitFor({ timeout: 20_000 });
    await mobile.locator('ion-button', { hasText: /Comprobar mi recibo/ }).waitFor({ timeout: 10_000 });
    await shot(mobile, '13-ya-votado');
  });

  await step('E14', 'Comprobar el recibo con el enlace del QR (código tras «#»)', async () => {
    await mobile.goto(`${APP}/recibo/${processId}#${receipt}`);
    await mobile.getByText(/Tu voto está en la urna/).waitFor({ timeout: 20_000 });
    await shot(mobile, '14-recibo-ok');
  });

  await step('E15', 'Tras el cierre, esperar el escrutinio y ver el resultado en la consola', async () => {
    // Through the console (it renews its own session): the access token seen at the start expires during the wait
    while (Date.now() < closesAt.getTime()) await sleep(10_000);
    for (let i = 0; ; i++) {
      await page.goto(`${APP}/admin/procesos/${processId}`);
      await page.waitForSelector('app-admin-page', { timeout: 30_000 });
      // The detail loads asynchronously: checking right after navigating only saw the spinner (run of 06/12)
      await page.locator('.meta app-status-badge').first().waitFor({ timeout: 30_000 });
      if (await page.locator('.meta app-status-badge', { hasText: /Escrutado/ }).count()) break;
      if (i >= 60) throw new Error('not tallied 10 minutes after closing');
      await sleep(10_000);
    }
    await page.goto(`${APP}/admin/resultados?proceso=${processId}`);
    await page.getByText(/Opción A/).first().waitFor({ timeout: 30_000 });
    await shot(page, '15-resultado');
  });
} finally {
  await browser.close();
}

const file = join(RESULTS, `${STAMP}-${version.commit}.json`);
writeFileSync(file, JSON.stringify({
  prueba: 'E2E flujo completo (interfaz)', fecha: new Date().toISOString(), commit: version.commit,
  versionValida: version.invalid.length === 0, avisosVersion: version.invalid, proceso: processId ?? null,
  resultado: failed ? `FALLO en ${failed}` : 'OK', pasos: steps,
}, null, 2), 'utf8');
log(`${failed ? `FALLO en ${failed}` : 'OK'} · ${file} · capturas en ${SHOTS}`);
process.exit(failed ? 1 : 0);
