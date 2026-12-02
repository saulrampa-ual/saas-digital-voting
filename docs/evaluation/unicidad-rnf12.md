# RNF-12 · Unicidad con envíos simultáneos (stack local completo)

Protocolo preparado el 01/12/2026, **antes de medir**. Parte del plan `plan-must-parciales.md` (paso 2).

## Por qué hace falta

La especificación (cap. 7, RNF-12) pide: *«prueba de envíos concurrentes del mismo votante para comprobar que
únicamente un voto queda en estado Contabilizable»*. La evidencia actual es
`VoterAccessScenariosIntegrationTest.twentySimultaneousAttemptsWithTheSameTokenGiveExactlyOneVote`: 20 intentos
simultáneos contra **voter-access solo**, con su base en Testcontainers. No recorre el camino real del voto
(gateway → ballot-box → voter-access, dos bases distintas, confirmación por grupos de IMP-64), así que no demuestra que
en la **urna** quede un único voto `COUNTABLE`. Esta prueba lo mide de extremo a extremo.

## Criterio de aceptación (no se cambia después de medir)

Cinco repeticiones; en cada una, un votante nuevo para el caso A y otro para el caso B.

| Caso | Qué se hace | Se cumple si |
| --- | --- | --- |
| A · mismo token | El votante obtiene su token y se lanzan **20 `POST …/votes` a la vez** con ese token, alternando opción A, opción B y voto en blanco | Exactamente **1** respuesta 201; las otras 19 son 409 («Ya has votado») |
| B · dos tokens del mismo votante | El votante entra dos veces (dos códigos, dos tokens; el segundo revoca el primero) y se lanzan **10 envíos con cada token, intercalados, a la vez** | Exactamente **1** respuesta 201 entre los 20 |
| C · después de votar | El votante del caso A pide otro código y lo verifica; y se reenvía una vez su token ya usado | No recibe token nuevo (`hasVoted = true`) y el token usado responde 409 |

Y, al final, para el proceso entero (N = votantes con un 201, 10 si todo va bien):

1. Votos `COUNTABLE` en la urna = **N** y ninguno `SUBSTITUTED` (revoto fuera del MVP).
2. Recibos `VALID` = N.
3. Eventos `VOTE_RECEIVED` de la cadena = N, y la verificación del auditor da la cadena **íntegra**.
4. Participación (`votesCast`) = N, y tokens `CONSUMED` en voter-access = N.

**RNF-12 se acepta** si se cumplen A, B y C en las cinco repeticiones y los cuatro recuentos finales.
**Se rechaza** si en alguna repetición hay más de un 201 para un mismo votante o algún recuento final supera N.

Respuestas 5xx: no se descartan ni se ocultan. Si aparecen y la unicidad se mantiene, el resultado de RNF-12 no cambia
pero se informa el número y se registra como incidencia (IMPROVEMENTS). Si un 5xx deja un voto en la urna sin 201,
cuenta en el recuento y puede rechazar el criterio.

**Ejecución no válida (se repite con un `RNF12_RUN` nuevo y se informa también la descartada):** respuestas 404, 410 o
422 en los envíos (token mal preparado, caducado o proceso no abierto); algún servicio que no sea el del commit anotado;
el votante del caso A o B ya había votado antes de empezar.

## Condiciones (aprendidas de H1b, H1c y M2)

1. Commit anotado y **sin cambios sin confirmar en `backend/`** (si los hay, el script lo avisa y no vale).
2. Servicios arrancados con `.\scripts\dev\start-services.ps1 -Build` **después** del último cambio del backend y
   **sin** `-NoRateLimit`: se mide la configuración normal. El script comprueba que ningún fichero fuente del servicio
   (`src/main` y los `pom.xml`) es posterior a su `.jar` y que cada servicio arrancó después de compilar su `.jar`, con
   la hora de la primera línea de su log (fallo de la serie B de H1c). Comprobación corregida el 01/12/2026 tras la
   ejecución 1; ver el registro.
3. Organización propia `SEC` y un proceso nuevo por ejecución: ningún votante ha votado antes (fallo de P01 en H1b).
4. Mailpit: el script solo borra los correos que lee, por id. No ejecutar mientras se necesiten otros buzones.
5. Solo datos sintéticos (`rnf12-N-…@verivoto.test`). El script no imprime ni guarda tokens, códigos, enlaces,
   recibos ni la opción de cada votante; los recuentos de la base son agregados por estado.

## Cómo se ejecuta (desde la raíz del repositorio, PowerShell)

```powershell
docker compose -f infra/compose.yaml --env-file infra/.env up -d
.\scripts\dev\stop-services.ps1
.\scripts\dev\start-services.ps1 -Build
git rev-parse --short HEAD          # anotar
$env:DEMO_PASSWORD = '<contraseña de las cuentas de gestión, 12+ caracteres>'
$env:RNF12_RUN = '1'                # 2, 3… si hay que repetir
node scripts/evaluation/rnf12-unicidad.mjs
```

Dura unos 6–8 minutos (2 para que abra el proceso y unos 2 de esperas de reenvío del código). Al terminar imprime el
resumen y guarda `docs/evaluation/resultados-rnf12/rnf12-ejecucion-N.json` (sin datos personales ni secretos).

## Registro de ejecuciones

| Ejecución | Fecha | Commit | Proceso | A (5 rep.) | B (5 rep.) | C | COUNTABLE / recibos / eventos / participación / CONSUMED | 5xx | Cadena | Válida | Decisión |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 01/12/2026 10:32–10:36 | `1918e18` | #32 | 5 de 5 (1×201 y 19×409 en cada una) | 5 de 5 (1×201, siempre con T2) | 5 de 5 | 10 / 10 / 10 / 10 / 10 (y 5 `REVOKED`); 0 `SUBSTITUTED` | 0 | Íntegra | No (falsa alarma de la comprobación, ver nota) | Todos los criterios se cumplen; no cuenta hasta la ejecución 2 |
| 2 | 01/12/2026 10:47–10:51 | `1918e18` | #33 | 5 de 5 (1×201 y 19×409 en cada una; máx. 268 ms) | 5 de 5 (1×201, siempre con T2; máx. 282 ms) | 5 de 5 | 10 / 10 / 10 / 10 / 10 (y 5 `REVOKED`); 0 `SUBSTITUTED` | 0 | Íntegra (11 eventos) | Sí | **ACEPTADO** |

**Nota sobre la ejecución 1.** El script la marcó como no válida por la comprobación de versión, no por la prueba.
Las dos alarmas eran falsas: (1) Windows conserva la fecha de creación de un log que se sobrescribe, así que el script
leyó el 19/11 como hora de arranque, cuando los logs muestran que los cinco servicios arrancaron el 01/12 entre 10:29:00
y 10:29:03, después de compilar sus `.jar`; (2) election, voter-access y gateway tienen `.jar` del 27/11 (18:55–19:00
UTC), anteriores al último commit del backend (`ae632e9`, 19:24 UTC), pero ningún fichero fuente de esos servicios es
posterior a su `.jar` y Maven no los recompiló porque estaban al día. Se corrigió la comprobación (fuentes frente al
`.jar` y hora de la primera línea del log). Como la regla dice que una ejecución no válida se repite, la decisión se toma
con la ejecución 2 y la 1 se informa igualmente.
