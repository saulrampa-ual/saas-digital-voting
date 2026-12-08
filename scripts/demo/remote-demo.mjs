// Remote demo mode (tutor meeting 04/12/2026): the local stack reachable through one HTTPS tunnel (ngrok) so that the
// tutor and the examining board can vote from their own devices, with real emails. Local development only.
// Called by scripts/dev/remote-demo.ps1; it only changes Keycloak, through the local admin API:
//   node scripts/demo/remote-demo.mjs on https://<host>   realm frontendUrl = <host>, <host> allowed in verivoto-admin,
//                                                         and, when infra/.env has REMOTE_SMTP_HOST, the realm SMTP
//                                                         (login codes of the console) goes to that server
//   node scripts/demo/remote-demo.mjs off                 undo everything (localhost, SMTP back to Mailpit)
// Same realm changes as `seed-rnf4.mjs remote-on/remote-off` (D-57), plus the SMTP. Never prints passwords.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { KC, REALM, ROOT, http, log, readInfraEnv, createKeycloakAdmin } from './lib/common.mjs';

const env = readInfraEnv();
const LOCAL_ORIGIN = 'http://localhost:4200';
const withoutRemote = (list) => (list ?? []).filter((u) => u.startsWith(LOCAL_ORIGIN) || u === '+' || u === '/*');

async function adminClient(adm) {
  const { data } = await http('GET', `${KC}/admin/realms/${REALM}/clients?clientId=verivoto-admin`, { token: adm });
  if (!data[0]) throw new Error('client verivoto-admin not found');
  return data[0];
}

/** SMTP of the realm: the real server of infra/.env in remote mode, the one of the realm file (Mailpit) otherwise. */
function smtp(remote) {
  if (!remote || !env.REMOTE_SMTP_HOST) {
    const file = JSON.parse(readFileSync(join(ROOT, 'infra', 'keycloak', 'realm', 'verivoto-realm.json'), 'utf8'));
    return file.smtpServer;
  }
  for (const key of ['REMOTE_SMTP_PORT', 'REMOTE_SMTP_USERNAME', 'REMOTE_SMTP_PASSWORD', 'REMOTE_MAIL_FROM']) {
    if (!env[key]) throw new Error(`${key} is missing in infra/.env (see infra/.env.example)`);
  }
  return {
    host: env.REMOTE_SMTP_HOST, port: env.REMOTE_SMTP_PORT, from: env.REMOTE_MAIL_FROM, fromDisplayName: 'VeriVoto',
    auth: 'true', user: env.REMOTE_SMTP_USERNAME, password: env.REMOTE_SMTP_PASSWORD, starttls: 'true', ssl: 'false',
  };
}

async function remote(adm, url) {
  const origin = url ? new URL(url).origin : null;
  if (origin && !origin.startsWith('https://')) throw new Error('the public URL must be https://');
  const client = await adminClient(adm);
  const redirectUris = [...withoutRemote(client.redirectUris), ...(origin ? [`${origin}/*`] : [])];
  const webOrigins = [...withoutRemote(client.webOrigins), ...(origin ? [origin] : [])];
  const logout = (client.attributes?.['post.logout.redirect.uris'] ?? '').split('##').filter(Boolean)
    .filter((u) => u.startsWith(LOCAL_ORIGIN));
  if (origin) logout.push(`${origin}/*`);
  await http('PUT', `${KC}/admin/realms/${REALM}/clients/${client.id}`, { token: adm, body: {
    ...client, redirectUris, webOrigins, attributes: { ...client.attributes, 'post.logout.redirect.uris': logout.join('##') } } });
  // Frontend URL: issuer and front-channel URLs of realm "verivoto" only; master and /admin stay on localhost
  const smtpServer = smtp(Boolean(origin));
  await http('PUT', `${KC}/admin/realms/${REALM}`, { token: adm, body: { attributes: { frontendUrl: origin ?? '' }, smtpServer } });
  log(origin ? `remote ON: ${origin} (issuer ${origin}/realms/${REALM})` : 'remote OFF: back to localhost');
  log(`realm SMTP: ${smtpServer.host}:${smtpServer.port}`);
}

const [command, arg] = process.argv.slice(2);
const adm = await createKeycloakAdmin(env, 'unused-unused').token();
if (command === 'on') {
  if (!arg) throw new Error('usage: on https://<public-host>');
  await remote(adm, arg);
} else if (command === 'off') {
  await remote(adm, null);
} else {
  throw new Error('usage: remote-demo.mjs on https://<public-host> | off');
}
