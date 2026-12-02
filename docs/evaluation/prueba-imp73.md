# Prueba manual de IMP-73: «Te queda 1 intento»

Preparada el 30/11/2026. Comprueba en la aplicación real que, cuando al votante solo le queda un intento para el
código, el mensaje está en singular, en español y en inglés. La prueba unitaria ya pasa
(`voter-flow.page.spec.ts`, `npm run test:ci` 263/263); esta prueba confirma lo mismo con el backend real.

Duración: unos 25 minutos (12 de ellos esperando a que se cargue la demo). Solo datos sintéticos de la demo UAL.

## Qué se espera

El backend permite **5 códigos erróneos** (`max-failed-attempts: 5`) y al quinto bloquea el acceso 15 minutos.
Después de cada código erróneo, el votante ve:

| Código erróneo n.º | Español | Inglés |
| --- | --- | --- |
| 1 | El código no es correcto. Te quedan 4 intentos. | The code is not correct. You have 4 attempts left. |
| 2 | … Te quedan 3 intentos. | … You have 3 attempts left. |
| 3 | … Te quedan 2 intentos. | … You have 2 attempts left. |
| **4** | **El código no es correcto. Te queda 1 intento.** | **The code is not correct. You have 1 attempt left.** |
| 5 | Pantalla «Acceso bloqueado temporalmente» (no hace falta llegar aquí) | Ídem en inglés |

Antes de IMP-73, en el paso 4 salía «Te quedan 1 intentos».

## 1. Preparación

1. Comprobar que estás en la versión con IMP-73, la rama `fix/attempts-singular-text` (commit `1918e18`):
   ```powershell
   git switch fix/attempts-singular-text
   git log -1 --oneline -- frontend
   ```
   Tiene que salir `1918e18 fix(voter): singular text when one code attempt is left (IMP-73)`. Anota el commit de
   `git rev-parse --short HEAD` en el registro.
2. Arrancar todo, desde la raíz del repositorio:
   ```powershell
   docker compose -f infra/compose.yaml --env-file infra/.env up -d
   .\scripts\dev\stop-services.ps1
   .\scripts\dev\start-services.ps1
   ```
   En otra ventana: `cd frontend` y `npm start`. Si `npm start` ya estaba en marcha antes de los cambios, páralo
   (Ctrl+C) y vuelve a lanzarlo para que sirva los `i18n/*.json` nuevos.
3. Cargar una demo nueva con votantes sin usar (unos 12 min; crea las elecciones «… · IMP73»):
   ```powershell
   $env:DEMO_PASSWORD = '<contraseña de la demo>'
   $env:DEMO_SUFFIX = 'IMP73'
   node scripts/demo/seed-ual.mjs
   Remove-Item Env:DEMO_SUFFIX
   ```
   Tiene que terminar con `intact=true` y `DONE`.
4. Abrir `.local/demo-ual.md` y comprobar que la fecha de «Generado» es la de hoy y que los títulos acaban en
   «· IMP73». Vas a usar la sección **«Elección en curso … · IMP73»**, filas **Votante 3** y **Votante 4** (el script
   no los hace votar). No copies estos enlaces fuera de `.local/`.
5. Abrir Mailpit en `http://localhost:8025` en una pestaña.
6. En Chrome, abrir **una ventana de incógnito** para cada votante, para que no se mezclen las sesiones. Si quieres
   verlo también en móvil: F12 → Ctrl+Mayús+M → 360 × 640.

> **Atajo sin cargar una demo nueva.** Puedes usar un votante de una demo anterior que siga abierta (la «Elección en
> curso» dura 14 días), siempre que no haya votado ni esté bloqueado. Si al abrir el enlace sale «Ya has votado» o
> «Acceso bloqueado», usa otro o carga la demo nueva.

## 2. Prueba en español (Votante 3)

1. En la ventana de incógnito, abrir el **enlace personal del Votante 3**. El idioma debe ser el español (bandera de
   España marcada).
2. Pulsar **Empezar** y después **Enviarme el código**. Comprobar en Mailpit que ha llegado el correo del código para
   `presente.votante3@ual.test`. **No lo introduzcas todavía.**
3. Escribir un código erróneo, por ejemplo `000000` (si por casualidad tu código real es `000000`, usa `111111`).
   Anotar el mensaje: debe decir «Te quedan 4 intentos».
4. Repetir con códigos erróneos hasta el **cuarto**, anotando cada mensaje (3 y 2 intentos, en plural).
5. **Cuarto código erróneo:** el mensaje debe ser exactamente **«El código no es correcto. Te queda 1 intento.»**
   Hacer una captura (Win+Mayús+S) y guardarla en `.local/imp73/es-1-intento.png`.
6. Para dejar al votante sin bloquear: introducir ahora el **código correcto** de Mailpit. Se abre la papeleta; cierra
   la ventana **sin votar**. (Un código correcto pone a cero los fallos; si en lugar de eso fallas una quinta vez, el
   votante queda bloqueado 15 minutos, que también es correcto pero no hace falta.)

## 3. Prueba en inglés (Votante 4)

1. En una ventana de incógnito nueva, abrir el **enlace personal del Votante 4** y cambiar a inglés con la bandera
   antes de empezar.
2. Pulsar **Start** y después **Send me the code**, y comprobar que ha llegado a Mailpit para `presente.votante4@ual.test`.
3. Introducir 4 códigos erróneos anotando los mensajes (4, 3 y 2 «attempts left», en plural).
4. **Cuarto código erróneo:** debe decir exactamente **«The code is not correct. You have 1 attempt left.»** Captura
   en `.local/imp73/en-1-intento.png`.
5. Introducir el código correcto y cerrar la ventana sin votar.

> El mensaje se traduce en el momento en que aparece. Si cambias de idioma con el mensaje ya en pantalla, sigue en el
> idioma anterior hasta el siguiente intento: no es un fallo de IMP-73. Por eso cada idioma se prueba con un votante.

## 4. Registro

| Comprobación | Esperado | Resultado (cumple / no cumple) | Nota |
| --- | --- | --- | --- |
| ES, errores 1–3 | «Te quedan 4 / 3 / 2 intentos.» | | |
| **ES, error 4** | «Te queda 1 intento.» | | |
| EN, errores 1–3 | «You have 4 / 3 / 2 attempts left.» | | |
| **EN, error 4** | «You have 1 attempt left.» | | |
| Código correcto tras 4 errores | Abre la papeleta | | |

Fecha: ______ · Commit: ______ · Navegador: ______

**Cumple** si las dos filas en negrita cumplen. Si no cumple, comprobar primero que el frontend se reinició después
de los cambios (paso 1.2) y recargar la página con Ctrl+F5; si sigue fallando, anotar el texto exacto que sale.

## 5. Después

1. Pasar el resultado a `docs/ai/PROGRESS.md` (entrada del día) y, si cumple, cambiar en `docs/ai/IMPROVEMENTS.md` el
   estado de IMP-73 a «Verificada en la aplicación (fecha)».
2. Las capturas se quedan en `.local/imp73/` (fuera de git).
3. Si cumple, fusionar `fix/attempts-singular-text` en `dev` (`git switch dev` y `git merge --no-ff fix/attempts-singular-text`).

**Fuera de esta prueba:** el aviso de cuenta institucional equivocada (`voter.sso.mismatch`, «Te quedan {{remaining}}
intentos») tiene el mismo problema de singular y plural. Está anotado como IMP-84 (propuesta). Además, esa opción está
oculta en esta versión (`features.institutionalSso = false`), así que no se puede ver en la demo.
