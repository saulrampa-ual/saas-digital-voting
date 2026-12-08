# Prueba de punta a punta de la interfaz (E2E)

Petición del tutor (reunión del 04/12/2026): una prueba automática que use la interfaz como una persona, con una
herramienta como Selenium o Cypress, con script y **documentada paso a paso en la memoria**. Se usa **Playwright**
(ya está en el proyecto para los barridos de accesibilidad): maneja un Chromium real contra el sistema completo en
local, sin simulaciones.

Script: `scripts/evaluation/e2e-flujo-completo.mjs`. Resultado de cada ejecución:
`docs/evaluation/resultados-e2e/<fecha>-<commit>.json` (OK o FALLO por paso, con su tiempo); capturas en
`.local/e2e/<fecha>/` (no se suben a git; las que vayan a la memoria se copian a `Figuras/capturas/`).

## Cómo se ejecuta

Con el stack local arrancado y compilado (`start-services.ps1 -Build`), la consola en `http://localhost:4200`
(`npm start`), la demo UAL cargada (`reset-demo.ps1`) y el **modo remoto apagado** (los correos se leen en Mailpit):

```powershell
$env:DEMO_PASSWORD = '<la de la demo>'
node scripts/evaluation/e2e-flujo-completo.mjs
```

Dura unos 15 minutos (espera la apertura y el escrutinio). Se para en el primer paso que falla y lo deja anotado.

## Pasos y qué se comprueba

| Paso | Pantalla y acción | Se comprueba |
| --- | --- | --- |
| E01 | Consola: usuario, contraseña y código de 6 cifras (Mailpit) | Se entra en la consola (RF-04, RF-05a) |
| E02 | Crear proceso, paso 1: título y «Resultado solo para las personas del censo» | El asistente avanza |
| E03 | Paso 2: apertura dentro de 3 min y cierre 6 min después | El asistente acepta las fechas |
| E04 | Paso 3: lista `correo, nombre` primero con una línea sin coma y un correo repetido, después correcta | Errores con su número de línea y sin guardar nada; después, censo «<título> · lista» creado y elegido (IMP-87, D-68) |
| E05 | Paso 4: papeleta de opción única con dos opciones → «Crear proceso» → «Ver proceso» | Proceso creado como borrador (RF-06) |
| E06 | «Programar» y confirmar | Estado Programado y llega la invitación al primer votante (RF-07, RF-17) |
| E07 | «Compartir la votación» → «Obtener el enlace» | Enlace general `/votar/p/…` de 22 caracteres (IMP-91, D-70) |
| E08 | Móvil: enlace general → correo del censo → «Enviarme mi enlace» | Mensaje «Revisa tu correo» y llega un correo con un enlace personal **distinto** del de la invitación |
| E09 | Móvil: el enlace de la invitación | «Este enlace no es válido»: el nuevo sustituye al anterior (RI-12) |
| E10 | Móvil: enlace general con un correo fuera del censo | El mismo mensaje y ningún correo en 30 s (no revela quién está en el censo) |
| E11 | Móvil, ya abierta la votación: «Empezar», código, opción, «Revisar mi voto», «Confirmar y votar» | «Voto registrado» y código de recibo de 64 caracteres (RF-08, RF-09, RF-10) |
| E12 | «Descargar comprobante (PDF)» | Se descarga un PDF (IMP-89, D-71) |
| E12b | Móvil, con la votación abierta: enlace general → segundo correo del censo → «Enviarme el código» → código en la misma pantalla; después, un correo fuera del censo con el código `000000` | Se llega a la papeleta con un solo correo (sin enlace personal) y no se vota; fuera del censo, la misma pantalla de código y el mensaje «El código no es correcto o ha caducado…» (IMP-93, D-74) |
| E13 | Volver a abrir el enlace personal | «Ya has votado» y botón «Comprobar mi recibo» (RNF-12, IMP-90) |
| E14 | Abrir la comprobación con el enlace del QR (`/recibo/<id>#<código>`) | «Tu voto está en la urna», sin pulsar nada |
| E15 | Tras el cierre, la consola hasta ver el proceso Escrutado y sus resultados | Escrutinio automático y resultado visible (RF-13, RF-15) |

Secreto del voto: solo votan personas sintéticas, las capturas son de sus propias pantallas y el script no anota
qué opción elige nadie.

## Resultados

| Ejecución | Fecha | Commit | Válida | Resultado |
| --- | --- | --- | --- | --- |
| 1–6 | 06/12/2026 | `1edede2` | No cuentan | Fallos del script (servicios sin arrancar, localizadores, correo anterior tomado por el nuevo, límite de reenvío del código, espera de E15 sin cargar la página) y uno **real de la aplicación** en E14: el enlace del QR no comprobaba el recibo, porque la comprobación se lanzaba en el constructor, antes de recibir el `input` del proceso. Corregido en `receipt-check.page.ts` (a `ngOnInit`) con prueba unitaria |
| 7 | 06/12/2026 | `1edede2` + cambios sin commit | No | 15/15, pero la versión no se puede identificar |
| 8 | 06/12/2026 | `cde436a` | Sí | **15/15** |
| 9 | 07/12/2026 | `2bf2c29` | Sí | **15/15** sobre la versión con D-73 (urna barajada al escrutar); es la que se cita en la memoria |

Resultados: `resultados-e2e/2026-12-06T15-37-38-cde436a.json` y `2026-12-07T18-13-57-2bf2c29.json`; capturas en
`.local/e2e/` (no van al repositorio).
