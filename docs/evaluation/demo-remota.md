# Demo remota con ngrok y correo real (prueba con el tutor y defensa)

Indicación del tutor (reunión del 04/12/2026): una prueba real en la que Javi reciba el correo y vote desde su equipo,
y la misma configuración para la demo en vivo de la defensa, donde vota el tribunal. Script:
`scripts/dev/remote-demo.ps1` (deshacer con `-Off`). Se apoya en lo ya preparado para RNF-4 en remoto (D-57).

## Qué se publica

Solo el puerto **4200** (servidor de desarrollo de Angular), por un túnel HTTPS de ngrok. El propio servidor reenvía
`/api` (gateway), `/realms/verivoto` y `/resources` (Keycloak) según `frontend/proxy.conf.json`. La consola `/admin`
de Keycloak, el realm `master`, Mailpit, las bases de datos y los servicios siguen solo en `localhost`.

Por qué ngrok y no el *quick tunnel* de Cloudflare de RNF-4: la cuenta gratuita de ngrok da un **dominio fijo**, así
que el enlace que se manda a Javi no cambia entre arranques. Su contrapartida: una página de aviso de ngrok la primera
vez que se abre desde cada navegador (se pulsa «Visit Site») y un cupo mensual de tráfico, suficiente para estas pruebas.

## Una sola vez

1. Cuenta gratuita en <https://ngrok.com>, copiar el *authtoken* y el dominio estático gratuito (Domains).
2. ```powershell
   winget install --id Ngrok.Ngrok
   ngrok config add-authtoken <authtoken>
   ```
3. Gmail para el envío (una cuenta dedicada a VeriVoto es lo más limpio): activar la verificación en dos pasos y crear
   una **contraseña de aplicación** (Cuenta de Google → Seguridad → Contraseñas de aplicaciones).
4. En `infra/.env` (no se sube a git; plantilla en `infra/.env.example`):
   ```
   NGROK_DOMAIN=<tu-dominio>.ngrok-free.app
   REMOTE_SMTP_HOST=smtp.gmail.com
   REMOTE_SMTP_PORT=587
   REMOTE_SMTP_USERNAME=<cuenta>@gmail.com
   REMOTE_SMTP_PASSWORD=<contraseña de aplicación, sin espacios>
   REMOTE_MAIL_FROM=<cuenta>@gmail.com
   ```
5. Recompilar voter-access una vez (lee el usuario y la contraseña SMTP): `.\scripts\dev\start-services.ps1 -Build`.

## Antes de la prueba con Javi o de la defensa: datos limpios

```powershell
.\scripts\dev\reset-demo.ps1 -DemoPassword '<12+ caracteres>' -TribunalEmails 'correo1,correo2,correo3'
```

Borra **todos** los datos locales (las dos bases de PostgreSQL; pide escribir `BORRAR`) y vuelve a cargar solo la
demo UAL: cuentas de gestión, tres elecciones de ejemplo y las cuentas ADMIN «Tribunal 1», «Tribunal 2» y
«Tribunal 3» con la contraseña de `DemoPassword`. Con `-TribunalEmails` esas cuentas usan correos reales (en modo
remoto el código de inicio de sesión llega ahí); sin él, `tribunal1@ual.test`… y los códigos en Mailpit. Tarda unos
15 minutos. Se hace con el modo remoto apagado.

## Cada vez

```powershell
docker compose -f infra/compose.yaml --env-file infra/.env up -d
.\scripts\dev\start-services.ps1
# otra ventana: cd frontend; npm start
.\scripts\dev\remote-demo.ps1
```

El script termina con `REMOTE ON: console https://<dominio>/admin`. **No cerrar la ventana minimizada de ngrok.**

Para llegar a los votantes por WhatsApp: en la ficha del proceso programado o abierto, «Compartir la votación» →
«Enviar por WhatsApp». El enlace general (`/votar/p/…`) no lleva nada personal: cada persona escribe su correo y, si
está en el censo, recibe ahí su enlace personal (D-70).
Al acabar: `.\scripts\dev\remote-demo.ps1 -Off`.

En modo remoto **todos** los correos salen por Gmail: los votantes de la demo con direcciones `@ual.test` no
recibirán nada (Gmail rechaza esas direcciones). Para la prueba con Javi y para la defensa, crear un proceso cuyo censo
tenga direcciones reales (paso «Censo» → lista de correos, `correo, nombre`). Los códigos de inicio de sesión de la
consola también salen por Gmail, así que las cuentas de gestión que se usen deben tener un correo real.

## Límites

- Funciona solo mientras el portátil esté encendido, con el stack arrancado y el túnel abierto: para dejar el enlace a
  Javi «abierto hasta el 07/01» haría falta un servidor en la nube.
- Es el servidor de desarrollo de Angular, no una compilación de producción.
- Pendiente de comprobar en el primer ensayo: el inicio de sesión de la consola por el túnel, la llegada de los correos
  de Gmail y el voto completo desde un móvil con datos (fuera de la red de casa).
