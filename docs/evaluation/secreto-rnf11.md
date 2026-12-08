# RNF-11 · Secreto del voto: prueba de no correlación

Protocolo y criterio **fijados el 04/12/2026, antes de medir** (plan: `plan-must-parciales.md`, sección 3).

## 1. Modelo de atacante (por escrito)

- **A**: lee la base de ballot-box (`ballot_box_db`) completa.
- **B**: lee la base de voter-access (`voter_access_db`) completa.
- **C**: lee los logs de los cinco servicios (`.local/logs`).
- **A + B**: las dos bases a la vez, en reposo.

Fuera de alcance, ya declarado en la memoria: quien controla a la vez las dos bases y el tráfico **en tiempo real**, el
dispositivo del votante o la coacción.

## 2. Prueba

1. Proceso sintético con **N = 20** votantes que votan **uno a uno, en un orden al azar que se guarda**, eligiendo
   también al azar entre dos opciones (el script guarda la tabla real en `.local/rnf11/`, nunca en el repositorio).
   Votar uno a uno es el peor caso: es cuando el orden de llegada más se parece al orden de participación.
2. Tras el escrutinio, con solo los datos de A, de B, de C y de A + B, el script intenta emparejar votante y opción con
   cada método:
   - orden físico de las filas de `votes` (A) frente al orden de `access_credentials.otp_sent_at`, de
     `voting_tokens.expires_at` y del orden físico de `voting_tokens` (B);
   - `sequence` de `audit_events` frente a cualquier orden o marca de tiempo de voter-access (notificaciones, códigos);
   - día de `participation.voted_on` (todos votan el mismo día);
   - identificadores y huellas compartidos entre bases;
   - líneas de log con hora, token, recibo u opción junto a una identidad.
3. Para cada método se cuenta cuántos emparejamientos acierta frente a la tabla real.

## 3. Criterio de aceptación

Para cada método, el script ordena a los votantes según lo que ve B (hora del código `access_credentials.otp_sent_at`,
caducidad del token `voting_tokens.expires_at`, orden físico de `voting_tokens`) y las opciones según lo que ve A (orden
físico de `votes`), empareja por posición y cuenta los aciertos frente a la tabla real. Ese número se compara con
10 000 permutaciones al azar de las mismas opciones (prueba de permutación): **p** = proporción de permutaciones con
tantos aciertos o más.

RNF-11 se **acepta** si:

- en **todos** los métodos, **p ≥ 0,01** (el emparejamiento no es mejor que el azar) y ningún método acierta a los 20;
- ningún log contiene token, recibo, opción u hora junto a una identidad;
- la checklist `voting-secrecy-guard` cumple en sus 11 puntos.

Punto que más puede fallar (mirarlo primero): el orden físico de `votes`/`audit_events.sequence` frente a horas de
envío de códigos en `access_credentials.otp_sent_at` o de notificaciones. Si se puede emparejar por ahí, RNF-11 **no se
cumple** en esa versión; se corrige y se repite entera, informando las dos.

## 4. Resultados

| Ejecución | Fecha | Commit | Válida | Resultado |
| --- | --- | --- | --- | --- |
| 1 | 07/12/2026 | `cde436a` | — | **Abortada** por un error del script (cerraba el navegador antes de renovar la sesión durante la espera del escrutinio); no llegó a evaluar el criterio. Se corrigió el script (`4d139b1`) |
| 2 | 07/12/2026 | `4d139b1` | Sí | **No se cumple.** Con A + B se emparejan los 20 votantes con su opción en los cuatro métodos utilizables: hora del último código, caducidad del token y orden físico de `voting_tokens` (20/20, p = 0) y orden físico de `participation` (20/20, p = 0,0001). Logs, identificadores compartidos y esquemas, limpios |
| 3 | 07/12/2026 | `2bf2c29` | Sí | **Se cumple.** Tras la corrección D-73, los tres métodos de B basados en horas y tokens ya no tienen datos (0 filas: «no utilizables»); el orden físico de `participation` frente al de `votes` acierta 12/20, p = 0,4768 (no mejor que el azar). 0 líneas de log con recibo, token o correo junto a un voto; 0 identificadores compartidos; ninguna columna de identidad en A ni de voto en B |

**Corrección entre la 2 y la 3 (D-73, `2bf2c29`).** La urna reescribe sus votos en orden aleatorio dentro de la
transacción del escrutinio, y voter-access borra los tokens de voto y la hora del último código al publicarse el
resultado. Pruebas nuevas: `BallotBoxScenariosIntegrationTest.theTallyRewritesTheUrnSoItsOrderNoLongerFollowsTheArrivals`
y `VoterAccessScenariosIntegrationTest.publishingTheResultForgetsTheVotingTokensAndTheTimeOfTheLastCode`
(`mvnw verify` completo en verde el 07/12/2026).

**Checklist `voting-secrecy-guard` (07/12/2026, sobre `2bf2c29`).** Puntos 1–5 y 7–11: cumplen. Punto 6 (orden de
inserción no observable): cumple tras el escrutinio; mientras el proceso está abierto el orden físico de `votes` sigue
el de llegada (límite declarado en D-73).

**Límites declarados.** (1) Quien copie las dos bases **antes del escrutinio** puede emparejar por orden: se trata igual
que el atacante en tiempo real, fuera de alcance. (2) Las filas borradas quedan en los ficheros de datos y en el WAL
hasta que PostgreSQL las limpia (`VACUUM`); no son visibles por SQL, sí con acceso al disco. (3) Un proceso que no
llega a escrutarse conserva el rastro de voter-access. (4) N = 20 y una sola ejecución válida tras la corrección.

**Decisión: RNF-11 se cumple** frente a A, B, C y A + B en reposo después del escrutinio, con los límites anteriores.
Resultados: `resultados-rnf11/ejecucion-2.json` y `ejecucion-3.json` (la tabla real de cada ejecución queda solo en
`.local/rnf11/`).
