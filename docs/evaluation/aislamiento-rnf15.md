# RNF-15 · Aislamiento entre organizaciones (stack local completo)

Protocolo preparado el 02/12/2026, **antes de medir**. Parte del plan `plan-must-parciales.md` (paso 5).

## Qué pide el requisito y qué había

RNF-15 (cap. 7): *«Ningún usuario accede a datos de otra organización, comprobado con pruebas.»* Verificación:
*«pruebas de acceso cruzado entre tenants»*. Había pruebas HTTP con dos organizaciones en cada servicio
(`ElectionOrganizationIsolationIntegrationTest`, `IdentityAuthorizationIntegrationTest`, escenarios de voter-access y
ballot-box), pero cada una con su base en Testcontainers y sin el *gateway*, Keycloak ni los tokens reales, y sin un
inventario que asegure que se prueban **todos** los endpoints.

## Inventario (lectura del código, 02/12/2026)

43 endpoints de gestión en los cinco servicios (todos menos `/internal`, los del votante y los públicos). Todos entran
en la prueba salvo `POST /organizations` y `GET /organizations` (solo superadministrador, se prueban como control de
rol) y el público por diseño:

| Servicio | Endpoints |
| --- | --- |
| identity (12) | organizaciones (`GET`, `PATCH /{id}`), usuarios (`GET`, `POST`, `PUT …/role`), claves API (`GET`, `POST`, `DELETE /{id}`), trazabilidad (`GET /admin-actions`, `GET …/actors`); `POST` y `GET /organizations` |
| election (18) | censos (`GET`, `POST`, `GET /{id}`), personas (`GET`, `POST`, `PUT`, `DELETE`), importación, datos personales (`search`, `export`, `erasure`), procesos (`GET`, `POST`, `GET /{id}`, `PUT`, `schedule`, `archive`, `status-history`) |
| voter-access (5) | notificaciones, recordatorios (`POST`, `DELETE`), reintento, participación |
| ballot-box (8) | eventos y verificación (`GET`, `POST`, `GET`), resultado, votos contabilizados, CSV, acta; **`fingerprints` es público por diseño** (D-37: huellas siempre públicas; solo devuelve estado y huellas) |

Fuera de esta prueba: las rutas del votante (`/links/{token}`, papeleta, voto, recibo, resultado con token), que no
dependen de la organización sino de un secreto del votante, y `/public/results/{uuid}`, público por diseño (D-16).

## Montaje

- **Organización A = `SEC`** (la víctima). En cada ejecución sus cuentas crean datos nuevos con marcas únicas: un censo
  con una persona, un proceso en borrador, un segundo censo y un proceso que se abre a los 2 minutos con un
  recordatorio programado, y una clave API. Además se usan un usuario de `SEC` y un proceso `SEC` ya escrutado.
- **Organización B = `SECB<N>`** (la que intenta entrar), activa, con ADMIN, CENSUS_MANAGER y AUDITOR propios y una clave
  API propia (token `INTEGRATION`, RF-21).
- Cada endpoint se llama **por el gateway** con el token de B **del rol que lo podría usar en su propia organización**
  (así un 403 no se debe al rol) y con los identificadores de A. Los cuerpos de las peticiones son válidos (así un 400
  no tapa la comprobación).

## Casos y criterio de aceptación (no se cambia después de medir)

1. **Acceso directo a un recurso de A** (con su id en la ruta, 34 casos con tokens de usuario de B, más 4 con su token `INTEGRATION`; el texto decía 35 por un error de suma, corregido el 02/12/2026): se cumple
   si la respuesta es **403 o 404** y su cuerpo no contiene ninguna marca de A (nombres, títulos, correo de la persona,
   nombre de la clave, correo del usuario). Un 409 o 422 cuenta como fallo: delata que el recurso se encontró.
2. **Listados** (`GET /censuses`, `/processes`, `/api-keys`, `/admin-actions`, `…/actors`): 200 sin ningún elemento ni
   marca de A (o 403).
3. **Búsqueda de datos personales** con el correo de la persona de A: sin resultados (200 vacío o 404) y sin la marca.
4. **Nada cambia en A:** después del barrido, con las cuentas de A: la organización sigue activa; el usuario conserva su
   rol; la clave sigue activa; el censo tiene las mismas personas y la persona no cambió; el borrador no cambió; el
   proceso escrutado sigue escrutado; el recordatorio sigue programado y no hay otro.
5. **Controles positivos:** los mismos GET con los tokens de A responden 200 (si no, la prueba usaba ids equivocados y la
   ejecución no es válida).
6. **Control de rol:** `POST` y `GET /organizations` con el ADMIN de B → 403.
7. **`/internal` por el gateway** → no se enruta (404), sin datos.
8. **Público por diseño:** `fingerprints` de A responde 200 solo con estado y huellas, sin marcas.

RNF-15 se **acepta** si se cumplen los ocho puntos.

**Ejecución no válida:** versión distinta del commit anotado o cambios sin confirmar en `backend/`; algún control
positivo distinto de 200; no hay ningún proceso `SEC` escrutado sin archivar; el proceso de A no se abre.

## Condiciones

1. Commit anotado; servicios con `start-services.ps1 -Build`.
2. Solo datos sintéticos. El script no imprime ni guarda tokens, códigos, enlaces ni secretos de claves; guarda el
   estado HTTP de cada caso y si el cuerpo contenía alguna marca (no el cuerpo).
3. Al terminar, el ADMIN de cada organización revoca su clave API. La organización B queda activa en la base local.

## Cómo se ejecuta

```powershell
$env:DEMO_PASSWORD = '<contraseña de gestión>'
$env:RNF15_RUN = '1'
node scripts/evaluation/rnf15-aislamiento.mjs
```

Unos 5 minutos. Guarda `docs/evaluation/resultados-rnf15/rnf15-ejecucion-N.json`.

## Registro de ejecuciones

| Ejecución | Fecha | Commit | 1 · directos | 2 · listados | 3 · búsqueda | 4 · sin cambios en A | 5 · controles | 6 · rol | 7 · internal | 8 · público | Válida | Decisión |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 02/12/2026 14:00–14:03 | `459131b` | 38 de 38 | 6 de 6 | 404, 0 entradas | 9 de 9 | 14 de 14 | 403 / 403 | 404 | 200, solo estado y huellas | No (ver nota) | Se repite como ejecución 2 |
| 2 | 02/12/2026 15:20–15:24 | `459131b` | 38 de 38 | 6 de 6 | 404, 0 entradas | 9 de 9 | 14 de 14 | 403 / 403 | 404 | 200, solo estado y huellas | Sí | **ACEPTADO** |

**Ejecución 1.** Todos los criterios se cumplieron, pero la comprobación de versión la marcó como no válida: en
identity-service y ballot-box había ficheros fuente más nuevos que su `.jar`. No era un cambio de código: la fusión de
`fix/identity-app-role` en `dev` (`63a508b`, 02/12 13:45) volvió a escribir esos ficheros con el mismo contenido con el
que se habían compilado los `.jar`, y les puso la hora de la fusión. Como dice la regla, se recompila
(`start-services.ps1 -Build`) y se repite como ejecución 2; la 1 se informa. El protocolo decía 35 + 4 casos directos; son 34 + 4 = 38 (error de suma; el
inventario y el criterio no cambian).
