# RNF-13 · Parte 1: alteraciones de la cadena de la urna (stack local completo)

Protocolo preparado el 01/12/2026, **antes de medir**. Parte del plan `plan-must-parciales.md` (paso 4). La parte 2
(registro de acciones administrativas, RF-19) tendrá su propio protocolo.

## Qué pide el requisito

RNF-13 (cap. 7): *«El registro usa hash encadenado y cualquier alteración se detecta. Toda acción administrativa queda
registrada y no es editable.»* Verificación: *«prueba de alteración del registro y auditoría»*. Hasta ahora la
evidencia eran pruebas del dominio (`ChainVerifier`) y la cadena íntegra tras H1c; no se había alterado la base real.

## Modelo de la prueba

Quien altera es alguien con acceso de escritura a la base de la urna (`pg-ballot`): se usa el superusuario de
PostgreSQL, que equivale a tener las credenciales del rol `ballot_box` (propietario de las tablas). Quien detecta es la
verificación del AUDITOR (`POST …/audit-events/verification`, D-38) y el escrutinio, que verifica antes de publicar.

**Límites declarados antes de medir** (ya documentados en D-38 y ADR-0007; decisión del autor del 01/12/2026, no
cuentan para el criterio):

- **L1.** Cambiar la opción de un voto guardado *antes* del escrutinio no se detecta: la cadena no contiene opciones,
  para no dar el orden de los votos junto a su opción (RNF-11). *Después* del escrutinio sí, con la huella del
  resultado (D-37). La prueba incluye el caso C13 solo para documentar el límite.
- **L2.** Quien pueda escribir en la base puede reescribir toda la cadena de forma coherente (huellas, cabeza y huella
  final). Ninguna verificación interna lo detecta; solo una copia externa de la huella final publicada. No se prueba.

## Casos (un proceso sintético nuevo por caso, 3 votos cada uno: opción, opción y blanco)

Eventos de cada proceso: 1 = `OPENED`, 2–4 = `VOTE_RECEIVED`; después del cierre, `CLOSED` y `FINAL_HASH_PUBLISHED`.

| Caso | Alteración | Cuándo | Se espera |
| --- | --- | --- | --- |
| C0 | Ninguna (control) | — | Cadena íntegra antes y después del cierre; escrutinio publicado; la huella del resultado se recalcula igual |
| C1 | Cambiar `payload_hash` del evento 3 | Abierto | Detectada (`HASH_MISMATCH`) |
| C2 | Cambiar `event_hash` del evento 2 | Abierto | Detectada (`HASH_MISMATCH`, `BROKEN_LINK`) |
| C3 | Borrar el evento 3 | Abierto | Detectada (`SEQUENCE_GAP`/`BROKEN_LINK`, `VOTE_COUNT_MISMATCH`) |
| C4 | Borrar el último evento (4) | Abierto | Detectada (`HEAD_MISMATCH`, `VOTE_COUNT_MISMATCH`) |
| C5 | Intercambiar el orden de los eventos 2 y 3 | Abierto | Detectada |
| C6 | Añadir un voto y un recibo sin su evento | Abierto | Detectada (`VOTE_COUNT_MISMATCH`) |
| C7 | Borrar un voto | Abierto | Detectada (`VOTE_COUNT_MISMATCH`) |
| C8 | Intercambiar la posición de las opciones 1 y 2 | Abierto | Detectada (`BALLOT_MISMATCH`) |
| C9 | Cambiar la opción de un voto | Tras el escrutinio (sobre C0) | La huella del resultado recalculada (como hace el navegador, D-37) **no** coincide con la publicada |
| C10 | Cambiar la huella final guardada | Tras el escrutinio (sobre C0) | Detectada (`FINAL_HASH_MISMATCH`) |
| C11 | Intercambiar los textos (es) de las opciones 1 y 2 | Abierto | Detectada |
| C12 | Cambiar el texto (es) de la pregunta | Abierto | Detectada |
| C13 | Cambiar la opción de un voto | Abierto (antes del escrutinio) | **Límite L1**: se espera que no se detecte; solo se documenta |

«Detectada» quiere decir, para C1–C8, C11 y C12: (1) la verificación del auditor da `intact = false`; (2) queda una
incidencia `CHAIN_BROKEN` del proceso; (3) tras el cierre, el escrutinio **no** publica (el proceso no pasa a `TALLIED`
y el resultado no está disponible) durante al menos 90 s (el escrutinio lo intenta cada 10 s). Para C10, (1) y (2).

**Aviso previo (lectura del código, 01/12/2026):** la huella de la papeleta del evento `OPENED`
(`BallotSnapshot.canonicalBallot`) incluye tipo, voto en blanco, censo y el id y la posición de cada opción, **no los
textos**. Por eso se espera que C11 y C12 **no** se detecten. Se prueban igualmente: si no se detectan, RNF-13 no se
cumple por esos casos y la corrección se registra como mejora para que el autor la apruebe.

## Criterio de aceptación de la parte 1 (no se cambia después de medir)

Se cumple si C0 es correcto y C1–C12 se detectan como se describe. C13 no cuenta (L1) y se informa.

**Ejecución no válida (se repite con un `RNF13_RUN` nuevo):** un servicio que no es el del commit anotado; cambios sin
confirmar en `backend/`; una alteración que no se pudo aplicar o que terminó después del cierre; un proceso que no abre
o no cierra; C0 no se escruta (sin C0 no se puede comprobar que el escrutinio bloqueado es por la alteración).

## Condiciones

1. Commit anotado y sin cambios sin confirmar en `backend/`.
2. Servicios con `.\scripts\dev\start-services.ps1 -Build` (sin `-NoRateLimit`).
3. Organización `SEC`, trece procesos nuevos por ejecución, 39 votantes sintéticos (`rnf13-N-…@verivoto.test`).
4. **Los procesos alterados quedan rotos para siempre en la base local**, a propósito (aprobado por el autor el
   01/12/2026). Solo se tocan filas de los procesos de esta ejecución, por su `process_id`.
5. El script no imprime ni guarda tokens, códigos, enlaces, recibos ni filas de votos; los recuentos son agregados.

## Cómo se ejecuta

```powershell
$env:DEMO_PASSWORD = '<contraseña de gestión>'
$env:RNF13_RUN = '1'
node scripts/evaluation/rnf13-cadena.mjs
```

Unos 10 minutos (2 hasta que abren, 5 abiertos y hasta 2 de espera del escrutinio). Guarda
`docs/evaluation/resultados-rnf13/rnf13-cadena-ejecucion-N.json`.

## Registro de ejecuciones

| Ejecución | Fecha | Commit | Procesos | C0 | C1–C8 | C9 | C10 | C11 | C12 | C13 (L1) | Válida | Decisión |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 01/12/2026 13:37–13:47 | `1918e18` | #38–#49 | Cumple (íntegra, escrutado, huella del resultado coincide) | 8 de 8 detectadas (cadena rota, `CHAIN_BROKEN`, sin escrutinio, resultado 409) | Detectada | Detectada (`FINAL_HASH_MISMATCH`) | **No detectada** (íntegra, escrutado) | **No detectada** (íntegra, escrutado) | No detectada, como se esperaba | Sí | **Parte 1 no se cumple** (C11, C12) |

**Ejecución 1.** Resultado conforme a la lectura previa del código: todas las alteraciones de eventos, votos, recibos,
posiciones y huella final se detectan y bloquean el escrutinio, pero cambiar los textos de las opciones o de la
pregunta en la base de la urna no se detecta, porque la huella de la papeleta del evento `OPENED` no incluye textos. La
corrección se propone como IMP-85. Si se aprueba, se mide de nuevo con la versión corregida como una serie nueva, y
esta ejecución se mantiene en el registro como resultado de la versión `1918e18`.

## Serie 2 · versión con IMP-85 (preparada el 01/12/2026, antes de medir)

IMP-85 aprobada por el autor e implementada (D-66): los procesos abiertos desde `verivoto.audit.ballot-texts-since`
(por defecto 2026-12-01 13:00 UTC) fijan en `OPENED` también los textos. Se repite la parte 1 **sin cambiar el script
ni el criterio**, con el mismo `scripts/evaluation/rnf13-cadena.mjs` y un `RNF13_RUN` nuevo, sobre la versión con el
cambio confirmado en un commit (la comprobación de versión exige `backend/` sin cambios sin confirmar). Lo que se espera
ahora: C11 y C12 detectados (`BALLOT_MISMATCH`); el resto, igual que en la ejecución 1. Condición adicional: los
procesos de la serie se abren después del corte (el script los programa a 2 minutos). En la memoria se informan las dos:
«no se cumple en `1918e18`; con IMP-85, …».

| Ejecución | Fecha | Commit | Procesos | C0 | C1–C8 | C9 | C10 | C11 | C12 | C13 (L1) | Válida | Decisión |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | 02/12/2026 09:29–09:39 | `5f40ebd` | #50–#61 | Cumple | 8 de 8 detectadas | Detectada | Detectada (`FINAL_HASH_MISMATCH`) | **Detectada** (`BALLOT_MISMATCH`, `CHAIN_BROKEN`, sin escrutinio, 409) | **Detectada** (ídem) | No detectada, como se esperaba (L1) | Sí | **Parte 1 se cumple** |
