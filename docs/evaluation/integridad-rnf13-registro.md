# RNF-13 · Parte 2: registro de acciones administrativas (stack local completo)

Protocolo preparado el 02/12/2026, **antes de medir**. Parte del plan `plan-must-parciales.md` (paso 4). La parte 1
(alteraciones de la urna) está en `integridad-rnf13-cadena.md` y se cumple desde el 02/12/2026 (serie 2).

## Qué pide el requisito

RNF-13 (cap. 7): *«… Toda acción administrativa queda registrada y no es editable.»* Verificación: *«prueba de
alteración del registro y auditoría»*. El registro es `admin_actions` en `identity_db` (D-44): identity guarda sus
acciones y election, voter-access y la urna las entregan desde su propia *outbox*. Dos disparadores rechazan
`UPDATE`, `DELETE` y `TRUNCATE`.

## Inventario de acciones administrativas (lectura del código, 02/12/2026)

Se recorrieron todos los endpoints de gestión de los cinco servicios (menos `/internal`). Todos los que cambian algo,
y las exportaciones y descargas, registran una acción; hay **23 tipos** (corregido el 02/12/2026: el protocolo decía 24 por un error de suma; la tabla siempre tuvo 23):

| Servicio | Tipos |
| --- | --- |
| identity | `ORGANIZATION_CREATED`, `ORGANIZATION_STATUS_CHANGED`, `USER_CREATED`, `USER_ROLE_CHANGED`, `API_KEY_CREATED`, `API_KEY_REVOKED` |
| election | `CENSUS_CREATED`, `VOTERS_IMPORTED`, `VOTER_ADDED`, `VOTER_UPDATED`, `VOTER_REMOVED`, `PROCESS_CREATED`, `PROCESS_UPDATED`, `PROCESS_SCHEDULED`, `PROCESS_ARCHIVED`, `PERSONAL_DATA_EXPORTED`, `PERSONAL_DATA_ERASED` |
| voter-access | `REMINDER_SCHEDULED`, `REMINDER_CANCELLED`, `NOTIFICATIONS_RETRIED` |
| ballot-box | `CHAIN_VERIFIED`, `RESULTS_EXPORTED`, `MINUTES_DOWNLOADED` |

No registran nada, y así debe ser: las acciones del votante (pedir código, verificarlo, entrar con cuenta
institucional y votar), por el secreto del voto (RNF-11), y las consultas (listados, detalle, búsqueda de datos
personales `POST /privacy/search`, que es una lectura). Los cambios de estado automáticos (apertura, cierre,
escrutinio) van al historial del proceso como «Sistema», no a este registro (D-37, D-44).

## Parte A · que no se pueda editar

Con `psql` en `pg-main`, como el rol de la aplicación (`SET ROLE identity`, el mismo que usa identity-service):

| Caso | Qué se intenta | Se cumple si |
| --- | --- | --- |
| A1 | `UPDATE` de una acción | Rechazado («admin_actions is append-only») |
| A2 | `DELETE` de una acción | Rechazado |
| A3 | `TRUNCATE` de la tabla | Rechazado |
| A4 | Desactivar el disparador (`ALTER TABLE … DISABLE TRIGGER`) y luego `UPDATE`, **dentro de una transacción que se deshace** | Rechazado: el rol de la aplicación no puede quitar la protección |

**Aviso previo (lectura del código):** `infra/postgres/main/01-create-service-databases.sh` hace al rol `identity`
propietario de `identity_db`, y Flyway crea la tabla con ese rol, así que es su **propietario**; en PostgreSQL el
propietario puede desactivar o borrar los disparadores de su tabla. Se espera que **A4 no se cumpla**. La prueba lo
comprueba sin dejar cambios (la transacción se deshace y al final se comprueba que los disparadores siguen activos y
la fila sigue igual). Si no se cumple, la corrección se registra como mejora para que el autor la apruebe.

**Límite propuesto L3 (no se prueba; pendiente de confirmar por el autor):** un superusuario de PostgreSQL puede
cambiar o borrar acciones, y no se detecta, porque el registro no lleva huellas encadenadas como la urna.

## Parte B · que toda acción quede registrada

El script hace **una vez cada uno de los 23 tipos** por la API, con las cuentas de la organización `SEC` y el
superadministrador, sobre datos sintéticos nuevos (una organización `SECX<N>` que se crea y se suspende, censos,
personas, un proceso abierto para el recordatorio, claves API que se crean y se revocan) y sobre un proceso `SEC` ya
escrutado (verificación, exportación, acta y archivo). Además, un votante sintético vota.

Se cumple si, tras esperar a las *outbox* (hasta 90 s): (1) cada acción hecha aparece en `admin_actions` con su tipo,
su organización y el `actorId` de la cuenta que la hizo, tantas veces como se hizo; (2) no aparece ninguna acción que no
se hiciera (en particular, ninguna por el voto ni por el acceso del votante); (3) en las acciones sobre personas del
censo no aparecen su nombre ni su correo; (4) el ADMIN de `SEC` las ve en `GET /api/v1/admin-actions` (RF-19).

## Criterio de aceptación de la parte 2 (no se cambia después de medir)

Se cumple si A1–A4 y B se cumplen. RNF-13 se **acepta** si se cumplen la parte 1 (ya cumplida, serie 2) y la parte 2,
con los límites L1, L2 (urna) y L3 (si el autor lo confirma) declarados.

**Ejecución no válida:** versión distinta de la del commit anotado o cambios sin confirmar en `backend/`; una acción
de B que la API rechaza por la preparación (por ejemplo, no hay ningún proceso `SEC` escrutado), en cuyo caso esa
acción no cuenta como registrada ni como no registrada y se repite.

## Condiciones

1. Commit anotado y sin cambios sin confirmar en `backend/`; servicios con `start-services.ps1 -Build`.
2. Organización `SEC` con al menos un proceso escrutado (los de RNF-13 parte 1 sirven).
3. Solo datos sintéticos. El script no imprime ni guarda tokens, códigos, enlaces, secretos de claves API ni datos de
   personas; de `admin_actions` lee tipo, organización, actor y si las etiquetas contienen el correo o el nombre.
4. La organización `SECX<N>` queda suspendida y las claves API revocadas; los usuarios y personas creados quedan en
   la base local (sintéticos).

## Cómo se ejecuta

```powershell
$env:DEMO_PASSWORD = '<contraseña de gestión>'
$env:RNF13_RUN = '1'
node scripts/evaluation/rnf13-registro.mjs
```

Unos 5 minutos. Guarda `docs/evaluation/resultados-rnf13/rnf13-registro-ejecucion-N.json`.

## Registro de ejecuciones

| Ejecución | Fecha | Commit | A1 | A2 | A3 | A4 | B (23 tipos) | Sin entradas de más | Sin datos de personas | Visible por RF-19 | Válida | Decisión |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 02/12/2026 11:42 | `5f40ebd` | Rechazado | Rechazado | Rechazado | Sin dato | — | — | — | — | **No** (interrumpida) | Se repite como ejecución 2 |
| 2 | 02/12/2026 11:50–11:53 | `5f40ebd` | Rechazado | Rechazado | Rechazado | **No rechazado** (el propietario desactivó el disparador y editó; deshecho, disparadores activos y fila igual después) | 23 de 23 tipos, 25 de 25 acciones | Sí | Sí (0) | Sí (23 de 23) | No (falsa alarma: el script buscaba 24 tipos) | Se repite como ejecución 3 |
| 3 | 02/12/2026 11:56–11:59 | `5f40ebd` | Rechazado | Rechazado | Rechazado | **No rechazado** (deshecho; disparadores activos y fila igual después) | 23 de 23 tipos, 25 de 25 acciones (proceso escrutado #49) | Sí | Sí (0) | Sí (23 de 23) | Sí | **Parte 2 no se cumple** (A4) |

**Ejecución 3.** En la versión `5f40ebd`, el registro rechaza modificar, borrar y vaciar la tabla, y todas las
acciones administrativas quedan registradas, sin entradas de más ni datos de personas del censo. Pero el rol de la
aplicación es el propietario de la tabla y puede desactivar el disparador (A4). La corrección se propone como IMP-86.

**Ejecución 2.** El script la marcó como no válida porque contaba 24 tipos, un error de suma del protocolo, no un fallo
de la preparación: se hicieron los 23 tipos del inventario y todas las acciones quedaron registradas. Como en RNF-12, la
regla dice que una ejecución no válida se repite, así que se corrige el número y la decisión se toma con la ejecución 3;
la 2 se informa.

**Ejecución 1 (interrumpida).** El script se paró por un fallo suyo: la consulta que comprueba los disparadores al
final de la parte A no convertía `tgenabled` (tipo `"char"`) a texto. Antes de pararse, A1–A3 fueron rechazados por el
disparador; A4 no dio error, lo que apunta a que el rol propietario pudo desactivarlo (la transacción se deshizo), pero
la ejecución no guardó el resultado y no cuenta. La parte B no empezó: no se creó ningún dato. Se corrigió la consulta
y se repite como ejecución 2.

## Serie 2 · versión con IMP-86 (preparada el 02/12/2026, antes de medir)

IMP-86 aprobada por el autor e implementada (D-67): identity-service se conecta como `identity_app`, sin propiedad, y
Flyway migra como `identity`. **L3 queda declarado** (decisión del autor del 02/12/2026): un superusuario de
PostgreSQL, o quien tenga las credenciales del rol de migración `identity`, puede quitar la protección y el cambio no
se detecta.

Se repite la parte 2 **con el mismo criterio** y el mismo script, que ahora prueba la parte A con el rol con el que se
conecta el servicio (`identity_app` si existe) y comprueba en `pg_stat_activity` que el servicio está conectado solo
como `identity_app` (si no, la ejecución no es válida). Lo que se espera: A1–A3 rechazados (por permisos), **A4
rechazado** («must be owner») y B igual que en la ejecución 3. En la memoria se informan las dos: «no se cumple en
`5f40ebd`; con IMP-86, …».

| Ejecución | Fecha | Commit | Rol probado | A1 | A2 | A3 | A4 | B (23 tipos) | Sin entradas de más | Sin datos de personas | Visible por RF-19 | Válida | Decisión |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 4 | 02/12/2026 13:34–13:37 | `15edefc` | `identity_app` (el servicio solo conectado así) | Rechazado (permisos) | Rechazado (permisos) | Rechazado (permisos) | **Rechazado** («must be owner»); disparadores activos y fila igual | 23 de 23 tipos, 25 de 25 acciones (proceso escrutado #50) | Sí | Sí (0) | Sí (23 de 23) | Sí | **Parte 2 se cumple** |

Con la parte 1 (serie 2) y la parte 2 (ejecución 4) cumplidas, **RNF-13 se acepta** con los límites L1, L2 y L3 declarados.
