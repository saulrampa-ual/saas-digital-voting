# Plan para cerrar los siete Must con «evidencia parcial»

Preparado el 30/11/2026 sobre `1918e18`. Afecta a la tabla 13.2 (`evaluacion_resultados.tex`, `tab:evidencia-rnf`) y al
resumen que la sigue: «tres están aceptados (RNF-1, RNF-3 y RNF-6) y los siete restantes tienen evidencia parcial».

## 1. Por qué siguen en «evidencia parcial»

La propia memoria define «Aceptado» como *se midió el criterio del protocolo y se alcanzó*. En los siete casos lo que
falta casi nunca es código: falta **un protocolo con el criterio fijado antes de medir, ejecutado sobre el stack local
completo (PostgreSQL real, Keycloak, gateway) en un commit anotado y con el resultado registrado**, como se hizo con
H1a, H1b y RNF-4. Hoy la evidencia son pruebas de Testcontainers o unitarias citadas sueltas, y el capítulo 13 dice
además que «las pruebas funcionales de extremo a extremo del stack completo continúan pendientes».

| RNF | Verificación que pide la especificación (cap. 7) | Lo que ya hay | Lo que falta |
| --- | --- | --- | --- |
| RNF-7 | Prueba funcional con **todos** los tipos de papeleta, incluidas selecciones no válidas | Pantalla de revisión; «no vota sin selección»; error de papeleta incompleta | Cubrir los dos tipos (`SINGLE_CHOICE` y `YES_NO_ABSTAIN`, con y sin voto en blanco) en el flujo real: resumen + confirmación siempre, aviso antes de avanzar |
| RNF-11 | Revisión del modelo de datos **y prueba de no correlación** | Esquemas sin vínculo; la emisión no registra token, recibo ni opción | La prueba de no correlación (no existe) y la revisión de logs del stack real |
| RNF-12 | Envíos concurrentes del mismo votante → un solo voto Contabilizable | 20 envíos simultáneos en Testcontainers; restricción única | Repetirlo a través del gateway con el stack real y contar `COUNTABLE` en la urna |
| RNF-13 | Prueba de alteración del registro y auditoría | Verificación de la cadena; tabla solo de añadir; escrutinio bloqueado | Alterar la base real y ver que se detecta y bloquea; comprobar que **toda** acción administrativa queda registrada |
| RNF-14 | Pruebas de seguridad: hash con sal, bloqueo tras 5 fallos, segundo factor, **HTTPS**, sesión con caducidad | Lado votante (bloqueo, reenvío, un solo uso, límite por IP, audiencia JWT) | Lado gestión (Keycloak: política, bloqueo 5, OTP por correo, caducidad 5 min / 30 min / 8 h) probado; **HTTPS sin evidencia** |
| RNF-15 | Pruebas de acceso cruzado entre tenants | Pruebas HTTP con dos organizaciones en identity, election, voter-access y ballot-box | Inventario de **todos** los endpoints con datos de organización (resultados, actas, auditoría, exportaciones) y prueba por el gateway |
| RNF-16 | Revisión del modelo de datos y prueba del flujo de eliminación | `PrivacyServiceTest`, `PersonalDataServiceTest` | Inventario de datos personales con su justificación y borrado/anonimización de extremo a extremo |

## 2. Fallos anteriores que no hay que repetir

| Fallo | Dónde pasó | Regla para este plan |
| --- | --- | --- |
| Muestra o precondición que no cumplía el criterio | RNF-4 del 03/11 (2 de 5 sin formación previa, tiempos estimados) | Escribir el criterio, las precondiciones y cómo se mide **antes** de ejecutar |
| Datos contaminados | H1b, P01 invalidada: su entrada del censo ya tenía un voto | Demo nueva con sufijo propio (`DEMO_SUFFIX`) y comprobación de precondiciones al inicio del script |
| Se midió otra versión | H1c serie B: 3 ejecuciones nulas porque respondía el gateway antiguo | Antes de medir, comprobar que cada servicio que responde es el del commit anotado (versión/arranque) |
| Demasiado a la vez | M2: 636 pruebas simultáneas, 136 tiempos agotados | Ejecutar por bloques; repetir aislado lo que agote tiempo y decirlo |
| Cambiar el criterio a la vista del resultado | Riesgo constante (H1c lo evitó) | El criterio se fija en la sección 3 y no se toca; las series se informan completas |
| Configuración no representativa | Cuentas RNF-4 con código fijo `111111` (D-61) | Para RNF-14, comprobar que el subflujo de código fijo no existe en el realm evaluado; si existe, el segundo factor no se puede declarar |
| Cifras que no cuadran entre sitios | Resumen corregido el 30/11 (dos/ocho → tres/siete); tabla «a 20/11/2026» con datos del 28/11; párrafo «no permite declarar aceptados RNF-11–RNF-15» | Al cerrar, actualizar a la vez tabla, fecha, párrafo de integración, resumen, `TRACEABILITY.md`, `informe.md` y `preparacion-respuestas.md` |
| Afirmar más de lo medido | «Aceptado» con pruebas de mocks | Solo cuenta la prueba sobre PostgreSQL real o el stack; las unitarias son apoyo |
| Validez | Cobertura de ballot-box 44,9 % | Las pruebas nuevas de RNF-11/12/13 suben esa cobertura; citarlo en «Validez» |

Además: solo datos sintéticos, no nombrar a compañeros como confirmación, no dejar copias de prueba en el árbol del
repo (salidas en `.local/` o `tmp/` ignorados) y sin commits hasta que el autor confirme.

## 3. Criterio de aceptación de cada uno (fijar antes de medir)

**RNF-7.** Para cada tipo de papeleta (`SINGLE_CHOICE` con y sin blanco, `YES_NO_ABSTAIN`), en 360 y 1280 px:
(a) no se puede avanzar sin selección válida y se ve el aviso en la misma pantalla; (b) siempre aparece el resumen con
la opción elegida y un botón de confirmación explícita; (c) volver desde el resumen permite cambiar la selección sin
emitir voto; (d) la urna solo recibe el voto tras confirmar. Acepta si se cumplen las cuatro en todos los casos.
*Herramienta:* Playwright contra el stack local (patrón de `capturas-votante.mjs`) + consulta a la urna.

**RNF-11.** Modelo de atacante fijado por escrito: (A) quien lee la base de ballot-box; (B) quien lee la de
voter-access; (C) quien lee los logs de todos los servicios. Fuera de alcance, declarado: quien controla a la vez las dos
bases y el tráfico en tiempo real (limitación ya escrita). Prueba: demo con N ≥ 20 votantes que votan en un orden y con
opciones conocidas; con solo los datos de A, B o C (y A+B), intentar emparejar votante y opción por orden de filas,
`sequence` de `audit_events`, fecha `voted_on`, identificadores o huellas. Acepta si ningún método supera el azar
(ningún emparejamiento seguro) y ningún log contiene token, recibo, opción ni hora junto a la identidad. Seguir
la checklist del skill `voting-secrecy-guard`. Ojo: el orden físico de `votes` y `audit_events.sequence` frente a
logs con hora de voter-access o del gateway es el punto que más puede fallar; mirarlo primero.

**RNF-12.** A través del gateway, con el stack real: 20 envíos simultáneos con el mismo token (y, aparte, 20 con tokens
distintos del mismo votante si el flujo lo permite). Acepta si en las cinco repeticiones queda exactamente 1 voto
`COUNTABLE`, 1 recibo `VALID`, `participation.has_voted = true` y la cadena íntegra; el resto recibe un error controlado.
Nota: el límite por IP (IMP-21) puede responder 429; registrarlo y no confundirlo con la unicidad.

**RNF-13.** Sobre una copia de la demo: (a) `UPDATE`/`DELETE` en `audit_events` por el usuario de la aplicación → lo
rechaza el trigger; (b) alteración como superusuario (saltándose el trigger) de una opción, de un `payload_hash` y
borrado de un evento → la verificación detecta cada caso, se registra `CHAIN_BROKEN` y el escrutinio queda bloqueado;
(c) lista de acciones administrativas del cap. 7/RF-19 y, para cada una, ejecutarla y comprobar su entrada en el
registro de identity, sin poder editarla. Acepta si (a), (b) y (c) se cumplen en el 100 % de los casos.

**RNF-14.** Gestión (Keycloak, realm evaluado): hash de contraseña (algoritmo del realm), política ≥ 12, bloqueo al
5.º fallo, OTP por correo obligatorio, token de 5 min, sesión de 30 min de inactividad y 8 h máximo. Votante: lo ya
medido. HTTPS: **decidido por el autor el 04/12/2026, antes de medir: opción B** (el tutor no lo contestó en la
reunión). RNF-14 no puede quedar «aceptado»: como mucho, «evidencia parcial» con el resto de controles medidos. Opciones
que se consideraron:
- Opción A (recomendada): TLS local en el gateway y en Keycloak con certificado propio (mkcert) y prueba de que HTTP
  no sirve datos. Así RNF-14 puede quedar aceptado sin despliegue.
- Opción B: declarar HTTPS dependiente del despliegue (IMP-32). Entonces RNF-14 se queda en «evidencia parcial» y se
  dice por qué; no vale aceptarlo cambiando el criterio.

**RNF-15.** Inventario de endpoints (OpenAPI de los cinco servicios) con datos de organización. Para cada uno, con dos
organizaciones sintéticas y los roles de gestión, llamar por el gateway con un token de la otra organización. Acepta si el
100 % responde 403/404 sin datos en el cuerpo, incluidos resultados, actas, exportaciones y auditoría.

**RNF-16.** Inventario de datos personales por tabla y servicio con su finalidad (minimización). Flujo de extremo a
extremo: búsqueda de una persona, exportación (sin datos de voto) y borrado o anonimización según haya usado o no el
censo; después, consultar las bases y comprobar que no queda el dato y que el resultado y la cadena no cambian.

## 4. Orden y esfuerzo

| Paso | Qué | Esfuerzo | Depende de |
| --- | --- | --- | --- |
| 0 | Fijar en este fichero los criterios (sección 3) y la decisión de HTTPS | 30 min | Autor |
| 1 | Demo nueva con sufijo propio y script de comprobación de versión de cada servicio | 1 h | — |
| 2 | RNF-12 por el gateway — **hecho: aceptado el 01/12/2026** (`unicidad-rnf12.md`) | 1 h | 1 |
| 3 | RNF-7 con Playwright (dos tipos de papeleta) — **hecho: aceptado el 01/12/2026** (`papeleta-rnf7.md`) | 2 h | 1 |
| 4 | RNF-13 alteración + inventario de acciones administrativas — parte 1 (cadena) **se cumple el 02/12/2026** tras IMP-85 (`integridad-rnf13-cadena.md`, serie 2); parte 2 (acciones administrativas) **se cumple el 02/12/2026** tras IMP-86 (`integridad-rnf13-registro.md`, ejecución 4). **RNF-13 aceptado** | 2–3 h | 1 |
| 5 | RNF-15 inventario de endpoints y barrido cruzado — **hecho: aceptado el 02/12/2026** (`aislamiento-rnf15.md`, ejecución 2) | 2–3 h | 1 |
| 6 | RNF-16 inventario y flujo de borrado | 2 h | 1 |
| 7 | RNF-11 no correlación y revisión de logs | 3 h | 1, 2 |
| 8 | RNF-14 gestión + HTTPS (según opción) | 2 h (+2 h opción A) | 0 |
| 9 | Registrar resultados en `docs/evaluation/seguridad-must.md` (fecha, commit, comando, resultado) | 1 h | 2–8 |
| 10 | Actualizar memoria y documentos (ver sección 2, fila «Cifras») y recompilar el LaTeX | 1 h | 9 |

Si un criterio no se alcanza, se queda como está escrito: «no se cumple» o «evidencia parcial» con el motivo, y se
corrige el código y se repite la medición entera (como H1a), anotando las dos.

## 5. Texto final según el resultado

Si se aceptan los siete: «de los diez requisitos Must, los diez están aceptados con su criterio». Si RNF-14 queda en
opción B: «nueve están aceptados y RNF-14 tiene evidencia parcial porque HTTPS depende del despliegue». Si el tutor
pasa RNF-17 a Must (pregunta 3 de `preparacion-respuestas.md`), sumar uno al total y uno a «no se cumple».
