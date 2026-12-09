# Plan de pruebas · domingo 06/12/2026

Objetivo: dejar comprobado todo lo hecho tras la reunión con el tutor del 04/12/2026 (acta en
`docs/tutor/acta-reunion-2026-12-04.md`) y tener el modo remoto listo para la prueba con Javi y para la defensa.
Duración estimada: unas 3 horas. Datos sintéticos, salvo los correos reales de quien prueba (RNF-11: nunca se anota
qué vota cada persona).

Cómo anotar: en cada fila, «OK» o «FALLO» y, si falla, qué se vio y en qué fichero de `.local\logs` está el error.
Las capturas van a `.local\pruebas-2026-12-06\` (no se suben a git).

## Reparto en dos días (decidido el 06/12)

| Día | Apartados | Por qué |
| --- | --- | --- |
| **Domingo 06/12** (unas 3 h) | 0 (solo P5, el commit), 1, 2, 3, 3b, 3c | Todo en local con Mailpit: no necesita Gmail ni ngrok |
| **Lunes 07/12** (unas 2 h) | 0 (P1–P4), 4, 5, 6 | Necesita la contraseña de aplicación de Gmail y el móvil con datos |

En el reinicio del domingo (apartado 2) se pasa ya `-TribunalEmails 'saulrampa.06@gmail.com'`: en local su código
llega a Mailpit y el lunes, en modo remoto, llegará a Gmail sin tener que reiniciar otra vez la demo.

Estado revisado el 06/12 a las 14:10: rama `dev` sin commit (123 cambios); `NGROK_DOMAIN` relleno;
`REMOTE_SMTP_PASSWORD` **vacío** (el modo remoto se negará a arrancar hasta rellenarlo o vaciar `REMOTE_SMTP_HOST`);
`jspdf` y `qrcode` instalados; ninguna prueba ejecutada todavía.

Estado revisado el 08/12 a las 10:55 (el bloque del lunes pasa al martes 08/12): apartados 1–3c hechos el 06–07/12
(E2E 15/15 sobre `2bf2c29`; RNF-11, RNF-14 y RNF-16 con resultados en `docs/evaluation/`). Rama
`feat/tutor-feedback-2026-12-04`, 9 commits por delante de `dev`, sin cambios pendientes. Falta: P1–P4
(`REMOTE_SMTP_PASSWORD` sigue **vacío**; ngrok no se ha arrancado nunca, no hay `.local/logs/ngrok.log`), 4, 5 y 6.
F1–F2 se hacen en modo remoto, al votar desde el móvil en M10: el QR apunta al dominio desde el que se vota, y uno
generado en `localhost` no abre en el móvil.

Repetición tras D-74 a D-76 (08/12, commit `e4c237d`): `mvnw verify` BUILD SUCCESS; `npm run test:ci` 281/281 (antes, 1
fallo por tiempo en `public-results.page.spec.ts`, corregido dando 5 s a la comprobación); `npm run build` sin errores; E2E
16/16 con el paso nuevo E12b (`resultados-e2e/2026-12-08T14-38-02-e4c237d.json`; la ejecución anterior sobre `43cc01a`
falló en E11 porque el script abrió el enlace 3 s antes de que la apertura llegara a voter-access, corregido); RNF-14
ejecución 2: «EVIDENCIA PARCIAL», igual que la 1.

Prueba en el móvil de los cambios D-74 a D-76 y IMP-99/100 (08/12, noche, modo remoto, «Prueba remota 2» y «Prueba
remota 3», proceso n.º 23): censo en filas con error junto a la fila (OK); voto desde el enlace general con la votación
abierta y comprobante compartido a Gmail con el escudo (OK, 22:50); correos «Votación cerrada» y «Resultado publicado»
(OK); M14: resultado con el enlace personal tras el código y «Resultado verificado» en el navegador (OK); F3: acta en PDF
(OK). Fallos encontrados y corregidos esa noche: IMP-99 (lista del censo que se perdía y «elige un censo»; enlace para
compartir justo tras programar) e IMP-100 (campo del correo sin recuadro en el enlace general; «Espera un poco» sin
casillas). Observación: con 2 personas y 1 voto, el resultado revela el voto de quien votó (IMP-30).

## 0. Preparación (antes de empezar, ~30 min)

| N.º | Paso | Hecho |
| --- | --- | --- |
| P1 | Gmail: verificación en dos pasos **activada** (<https://myaccount.google.com/signinoptions/twosv>) y contraseña de aplicación creada (<https://myaccount.google.com/apppasswords>). Si Google no la ofrece: otra cuenta de Gmail solo para VeriVoto o Brevo (ver `docs/evaluation/demo-remota.md`) | |
| P2 | `infra/.env`: `REMOTE_SMTP_PASSWORD` (16 letras sin espacios) y `NGROK_DOMAIN` (dashboard de ngrok → Domains, sin `https://`) | |
| P3 | ngrok enlazado con la cuenta: `ngrok config add-authtoken <authtoken>` (una vez) | |
| P4 | Un móvil con **datos móviles** (wifi apagado) y WhatsApp | |
| P5 | Commit de lo pendiente en una rama (`feat/tutor-feedback-2026-12-04`) antes de borrar datos | |

## 1. Compilación y pruebas automáticas (~15 min)

```powershell
.\scripts\dev\stop-services.ps1
backend\mvnw.cmd -f backend\pom.xml verify
cd frontend; npm run test:ci; npm run build; cd ..
```

| N.º | Qué | Esperado | Resultado |
| --- | --- | --- | --- |
| A1 | `mvnw verify` de todo el backend | `BUILD SUCCESS` en los cinco servicios | |
| A2 | `npm run test:ci` | Todas las pruebas en verde (266 o más) | |
| A3 | `npm run build` | Sin errores | |

## 2. Datos limpios (~20 min, la mayor parte esperando)

```powershell
.\scripts\dev\reset-demo.ps1 -DemoPassword '<12+ caracteres>' -TribunalEmails 'saulrampa.06@gmail.com'
cd frontend; npm start
```

| N.º | Qué | Esperado | Resultado |
| --- | --- | --- | --- |
| R1 | El script pide escribir `BORRAR` | Sin `BORRAR` no hace nada | |
| R2 | Termina con `DEMO RESET` | `.local/demo-ual.md` nuevo, con las cuentas «Tribunal 1–3» | |
| R3 | Paso «Censo» del asistente en `http://localhost:4200/admin` (cuenta `admin@ual.test`) | Solo los tres censos de la demo; ninguno «· 2», «PRUEBA» ni «Censo de prueba» | |

## 3. Cambios de interfaz pedidos por Javi (en local, ~15 min)

| N.º | Pantalla | Esperado | Resultado |
| --- | --- | --- | --- |
| U1 | Inicio → «Primeros pasos» | Los cuatro enlaces (Crear proceso, Ir a Procesos, Ir a Participación, Ir a Resultados) en la misma línea, también al estrechar la ventana hasta que pasan a una columna | |
| U2 | Crear proceso, paso 1 | «Resultado solo para las personas del censo» / «Resultado público con un enlace» y la nota «Esto solo decide quién ve el resultado…» | |
| U3 | Detalle de un proceso | Etiquetas Pendiente/Actual/Hecho a la misma altura; más hueco bajo las fechas; la nota «Apertura y cierre…» separada del botón y con aspecto de aviso | |
| U4 | Votante que ya votó vuelve a abrir su enlace | «Ya has votado» con el texto del recibo y el botón «Comprobar mi recibo» | |
| U5 | Paso «Censo» → «O escribe aquí la lista de personas» con una línea sin coma, un correo mal escrito y un correo repetido | Errores con su número de línea; no se crea ningún censo | |
| U6 | La misma lista corregida (2 personas) → «Crear el censo con esta lista» | Censo «<título> · lista» creado y seleccionado, con 2 personas | |

## 3b. Prueba E2E automática de la interfaz (~20 min, en local)

```powershell
$env:DEMO_PASSWORD = '<la de la demo>'
node scripts/evaluation/e2e-flujo-completo.mjs
```

| N.º | Qué | Esperado | Resultado |
| --- | --- | --- | --- |
| E2E | Los 15 pasos de `docs/evaluation/e2e-flujo-completo.md` | `OK` y un fichero nuevo en `docs/evaluation/resultados-e2e/`. Si falla un selector (no la aplicación), corregir el script y repetir; anotar las dos ejecuciones | |

## 3c. Requisitos imprescindibles que faltan (~1 h, en local, con la demo y Mailpit)

Protocolos y criterios fijados el 04/12, antes de medir: `secreto-rnf11.md`, `acceso-rnf14.md` y
`datos-personales-rnf16.md`. Requieren commit hecho y `start-services.ps1 -Build` (si no, salen «NO VÁLIDA»).

```powershell
$env:DEMO_PASSWORD = '<la de la demo>'
$env:RNF14_RUN = "1"; node scripts/evaluation/rnf14-acceso.mjs          # ~3 min
$env:RNF16_RUN = "1"; node scripts/evaluation/rnf16-borrado.mjs         # ~10 min (espera el escrutinio)
$env:RNF11_RUN = "1"; node scripts/evaluation/rnf11-no-correlacion.mjs  # ~25 min (20 votos uno a uno y escrutinio)
```

| N.º | Qué | Esperado según el protocolo | Resultado |
| --- | --- | --- | --- |
| S14 | RNF-14 | «EVIDENCIA PARCIAL» (todo salvo HTTPS); `resultados-rnf14/ejecucion-1.json` | |
| S16 | RNF-16 | «SE CUMPLE»; `resultados-rnf16/ejecucion-1.json` | |
| S11 | RNF-11 | «SE CUMPLE» y después la checklist `voting-secrecy-guard`; `resultados-rnf11/ejecucion-1.json` | |

Si alguno sale «NO SE CUMPLE», no se toca el criterio: se anota, se corrige el código y se repite con el número de
ejecución siguiente, informando las dos (como RNF-13). En RNF-11 el riesgo conocido es el orden: la urna guarda los
votos en orden de llegada y voter-access guarda la hora del último código y la caducidad del token.

## 4. Modo remoto con ngrok y Gmail (~1 h 15 min)

```powershell
.\scripts\dev\remote-demo.ps1
```

| N.º | Qué | Esperado | Resultado |
| --- | --- | --- | --- |
| M1 | Salida del script | `REMOTE ON: console https://<dominio>/admin` y `Emails: real (smtp.gmail.com)` | OK (08/12 11:50). Antes, dos intentos con `ERR_NGROK_105` (authtoken mal guardado); el «·» sale como «Â·» en PowerShell 5.1, solo estético |
| M2 | Desde el móvil con datos: `https://<dominio>/admin` | Aviso de ngrok («Visit Site») una vez; después, inicio de sesión de Keycloak | OK (08/12, desde el móvil; el wifi aparece encendido en la captura) |
| M3 | Entrar como «Tribunal 1» (`saulrampa.06@gmail.com`) | El código de 6 cifras llega a Gmail (mirar también spam) y se entra en la consola | OK (08/12 11:53, código en la bandeja de entrada de Gmail, no en spam) |
| M4 | Crear un proceso «Prueba remota 06/12» con apertura en 15 min y cierre en 45 min, censo con la lista `saulrampa.06@gmail.com, Saúl` (y otro correo propio si lo hay), y programarlo | Proceso programado; llega a Gmail la invitación con un enlace `https://<dominio>/votar/…` | |
| M5 | Ficha del proceso → «Compartir la votación» → «Obtener el enlace» → «Enviar por WhatsApp» | Se abre WhatsApp con el mensaje y el enlace `https://<dominio>/votar/p/…` | OK (08/12 12:12, proceso «Prueba remoto 08/12»; «Otras apps» sin probar) |
| M6 | Abrir ese enlace en el móvil y escribir `saulrampa.06@gmail.com` | Mensaje «Revisa tu correo»; en unos minutos, un correo nuevo con un enlace personal **distinto** al de M4 | OK (08/12 12:16, con datos móviles 5G). Observación del autor: demasiados pasos con el enlace general → IMP-93 |
| M7 | El enlace personal de M4 (el antiguo) | Ya no vale («El enlace no es válido…»): el nuevo lo sustituye || OK (08/12 13:37, «Este enlace no es válido») |
| M8 | En el enlace general, un correo que **no** está en el censo | El mismo mensaje «Revisa tu correo»; no llega nada a ningún sitio || OK (08/12 13:25, `prueba@gmail.com`: mismo mensaje, ningún correo) |
| M9 | Pedir el enlace tres veces seguidas con el mismo correo | Solo un correo en esos 2 minutos || OK (08/12) |
| M10 | Cuando abra: votar desde el móvil con el enlace de M6 (código por correo, papeleta, revisar, confirmar) | «Voto registrado» y recibo || OK (08/12, datos móviles 5G) |
| M11 | Abrir otra vez el enlace personal | «Ya has votado» y «Comprobar mi recibo» || OK (08/12) |
| M12 | Enlace general con el correo que ya votó | Mismo mensaje y ningún correo || OK (08/12) |
| M13 | Comprobar el recibo desde el móvil | «Tu voto está en la urna» || OK (08/12) |
| M14 | Tras el cierre y el escrutinio: resultado en la consola y con el enlace personal | Resultado y huella; la verificación en el navegador coincide | |
| M15 | Participación y correos del proceso en la consola | Recuentos correctos; los correos pedidos desde el enlace general se cuentan pero no aparecen con nombre si fallan | |
| M16 | `.\scripts\dev\remote-demo.ps1 -Off` | `REMOTE OFF`; `http://localhost:4200/admin` funciona y los códigos vuelven a Mailpit | |

Si M3 o M4 fallan con el correo: en `.local\logs\voter-access-service.out.log` (invitaciones) o en
`docker compose -f infra/compose.yaml logs keycloak` (códigos de inicio de sesión) buscar `AuthenticationFailed`
o `535` (contraseña de aplicación incorrecta).

## 5. Comprobante en PDF y resultado en PDF (si ya están hechos, ~15 min)

| N.º | Qué | Esperado | Resultado |
| --- | --- | --- | --- |
| F1 | Tras votar, «Descargar comprobante (PDF)» | PDF con el título del proceso, el código de recibo y un QR; sin nombre ni correo || OK (08/12, `comprobante-voto-18.pdf`: título, código y QR; sin nombre ni correo). Observación: la cabecera solo lleva el texto «VeriVoto», sin el escudo |
| F2 | Leer el QR con la cámara del móvil | Abre la comprobación del recibo con el código ya puesto, y dice que el voto está en la urna || OK (08/12) |
| F3 | Resultado con el enlace personal o el público → «Descargar resultado (PDF)» | El acta del proceso, la misma que genera la consola | |

## 6. Cierre (~15 min)

| N.º | Paso | Hecho |
| --- | --- | --- |
| C1 | Anotar los resultados en este fichero y los fallos en `docs/ai/PROGRESS.md` («Pendiente») | |
| C2 | Si M1–M16 están en OK: mandar a Javi el enlace general de un proceso de prueba y pedirle que vote (correo antes del 14/12) | |
| C3 | Grabar el vídeo de respaldo de la defensa con este mismo flujo (votan al menos dos personas y se ve el resultado) | |
