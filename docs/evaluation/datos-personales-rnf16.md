# RNF-16 · Protección de datos personales: inventario y borrado de extremo a extremo

Protocolo y criterio **fijados el 04/12/2026, antes de medir** (plan: `plan-must-parciales.md`, sección 3). Mismo
método que RNF-12, RNF-13 y RNF-15: stack local completo, versión comprobada (`checkVersion`), datos sintéticos y
ejecución repetida si no es válida, informando las dos.

## 1. Inventario de datos personales (de las migraciones Flyway, 04/12/2026)

| Servicio · base | Tabla | Datos personales | Finalidad | Cuándo desaparecen |
| --- | --- | --- | --- | --- |
| identity · `identity_db` | `management_users` | nombre completo, correo | Cuentas de gestión y su rol (RF-02) | Al dar de baja la cuenta (fuera de RF-18, que es del votante) |
| identity · `identity_db` | `admin_actions` | `actor_name` (nombre de quien actúa) | Trazabilidad (RF-19), no editable (D-67) | Se conserva: obligación de trazabilidad; nunca guarda datos del votante, solo identificadores |
| identity · `identity_db` | `api_keys` | `created_by_name` | Quién creó la clave (RF-21) | Al revocarla se conserva como registro |
| Keycloak · `keycloak` | usuarios del realm `verivoto` | nombre, correo, huella de la contraseña | Inicio de sesión de gestión (RF-04) | Al borrar la cuenta |
| election · `election_db` | `voters` | nombre, correo, teléfono, identificador institucional, idioma | Censo (RF-03) | Borrado o anonimización por RF-18 (D-46) |
| election · `election_db` | `process_sync` | `payload` con el censo congelado mientras se entrega | Llevar el censo a voter-access (D-21) | Se vacía al entregarse (comentario de V3) |
| voter-access · `voter_access_db` | `roll_entries` | nombre visible, correo, idioma | Enviar invitaciones y códigos (RF-08, RF-17) | Anonimización por RF-18 (mensaje `ANONYMIZE`, D-46) |
| voter-access · `voter_access_db` | `notifications`, `participation`, `access_credentials`, `voting_tokens`, `share_links` | ninguno directo; referencias a `roll_entries` y huellas | Envío, participación por día, acceso | Siguen a la entrada del censo |
| ballot-box · `ballot_box_db` | `votes`, `receipts`, `audit_events` | **ninguno** (RNF-11) | Urna y verificación | No aplica |
| election, voter-access y ballot-box | `admin_action_outbox` | `payload` con `actor_name` de la cuenta de **gestión** que actúa; nunca datos del votante | Llevar la acción administrativa a identity-service (RF-19, D-44) | Se borra la fila cuando identity-service la acepta (comentario de V4 en election) |
| Mailpit (solo local) | buzón | correos de prueba | Desarrollo | Fuera del sistema evaluado |

> **Corrección del 07/12/2026.** La ejecución 2 encontró `admin_action_outbox.payload` fuera de este inventario en tres
> bases: la fila anterior se añadió entonces. Es un fallo del inventario, no del borrado; la prueba se repite entera
> (ejecución 3) con el inventario corregido.

Lo que el sistema **no** guarda, por diseño: dirección IP o agente de usuario junto a la identidad, hora del voto
(D-18), opción junto a ninguna identidad, recibo junto a la identidad (D-71).

## 2. Prueba de extremo a extremo

Datos sintéticos propios de la ejecución (correos `rnf16.<marca>@verivoto.test`):

1. **P1, persona que no ha usado ningún proceso**: está en un censo que no se ha usado.
2. **P2, persona que ha votado** en un proceso ya escrutado.

Pasos, por el gateway y con la cuenta ADMIN de la organización:

1. Buscar a P1 y a P2 por correo (`POST /api/v1/privacy/search`).
2. Exportar los datos de P2 (`POST …/export`) y comprobar que el fichero **no** contiene opción, recibo ni token.
3. Borrar a P1 y a P2 (`POST …/erasure`, `confirmed: true`).
4. Consultar las bases como superusuario, solo con recuentos (`psqlCounts`, nunca filas): el correo y el nombre de P1 y
   P2 no aparecen en `voters`, `roll_entries` ni `process_sync.payload`.
5. Comprobar que el proceso de P2 no cambia: mismo número de votos y de participantes, misma huella final y del
   resultado, y la verificación del auditor dice «íntegra».
6. Buscar otra vez a P1 y a P2: ningún resultado.

## 3. Criterio de aceptación

RNF-16 se **acepta** si se cumplen a la vez:

- el inventario de la sección 1 coincide con las tablas reales (ninguna columna personal fuera de él);
- la exportación de P2 no contiene ningún dato de voto;
- tras el borrado, 0 apariciones del correo y del nombre de P1 y P2 en las bases de election y voter-access;
- el resultado, la participación y la cadena del proceso de P2 no cambian;
- una segunda búsqueda no encuentra a ninguna de las dos personas.

Si falla alguna, «no se cumple» con el motivo; se corrige y se repite entera, informando las dos ejecuciones.

## 4. Resultados

| Ejecución | Fecha | Commit | Válida | Resultado |
| --- | --- | --- | --- | --- |
| 1 | 07/12/2026 | `cde436a` | — | **Abortada** por un error del script (cerraba el navegador antes de la espera del escrutinio); no llegó a evaluar el criterio |
| 2 | 07/12/2026 | `4d139b1` | Sí | **No se cumple**, solo por el inventario: `admin_action_outbox.payload` (election, voter-access y ballot-box) no estaba en la sección 1. Exportación, borrado (P1 eliminada, P2 anonimizada), 0 restos, proceso sin cambios y 0 resultados en la segunda búsqueda: correctos |
| 3 | 07/12/2026 | `2bf2c29` | Sí | **Se cumple.** Inventario igual a los esquemas; la exportación de P2 no contiene opción, recibo ni token; 0 apariciones de P1 y P2 en `voters`, `process_sync`, `roll_entries` y `admin_actions`; mismo número de votos y de participantes, misma huella final y del resultado, cadena íntegra; segunda búsqueda 404 para las dos |

Entre la 2 y la 3 solo cambió el inventario (fila de `admin_action_outbox`, sección 1); el commit `2bf2c29` incluye
además la corrección de RNF-11, que no toca los datos personales. Límite: los datos de las cuentas de gestión y de
Keycloak quedan fuera de RF-18 (sección 1). Resultados: `resultados-rnf16/ejecucion-2.json` y `ejecucion-3.json`.
