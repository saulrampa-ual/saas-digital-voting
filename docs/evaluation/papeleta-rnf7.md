# RNF-7 · Prevención de errores al votar (stack local completo)

Protocolo preparado el 01/12/2026, **antes de medir**. Parte del plan `plan-must-parciales.md` (paso 3).

## Por qué hace falta

RNF-7 (cap. 7): *«Antes de registrar un voto, el sistema deberá mostrar siempre un resumen de la selección y pedir
confirmación explícita, y avisar de cualquier selección no válida antes de avanzar de pantalla.»* Verificación:
*«prueba funcional con todos los tipos de papeleta (RF-09), incluidas selecciones no válidas»*.

La evidencia actual son pruebas del frontend con respuestas simuladas (`voter-flow.page.spec.ts`, `tests/e2e/`) y
pruebas del dominio de ballot-box por separado. No hay una prueba con el stack real que recorra **los dos tipos de
papeleta** (`SINGLE_CHOICE` y `YES_NO_ABSTAIN`, con y sin voto en blanco) y compruebe que ninguna selección no válida
llega a registrarse.

## Qué se prueba

Cuatro procesos sintéticos, uno por combinación: opción única con blanco, opción única sin blanco, sí/no/abstención
con blanco y sí/no/abstención sin blanco. En cada uno, tres votantes nuevos:

**Por la interfaz (Chromium, un votante a 360 × 640 y otro a 1280 × 800, en español).** Tras el código:

| Paso | Se cumple si |
| --- | --- |
| a · «Revisar mi voto» sin elegir | Aparece «Todavía no has elegido una opción.» (`role="alert"`) en la misma pantalla; no se pasa al resumen |
| b · Elegir una opción y «Revisar mi voto» | Pantalla «Revisa tu voto» con el texto exacto de la opción elegida, el aviso «Aún no has votado…» y los botones «Cambiar mi selección» y «Confirmar y votar» |
| c · «Cambiar mi selección» | Vuelve a la papeleta con la opción anterior marcada; se elige otra (el blanco si la papeleta lo permite) y el resumen muestra la nueva |
| d · «Confirmar y votar» | Solo ahora sale **una** petición `POST …/votes`, con la selección del resumen, y se muestra «Voto registrado» |

En los pasos a, b y c no puede salir ninguna petición `POST …/votes`.

**Por la API (selecciones que la interfaz no deja hacer), un votante con su token:** `{}` (sin selección),
`{"optionId": X, "blank": true}` (las dos cosas), `{"blank": false}`, una opción inexistente, una opción de **otro**
proceso y, en las papeletas sin blanco, `{"blank": true}`. Se cumple si **todas** responden 400 y, después, el mismo
token vota bien (201): una selección no válida no gasta el token ni registra voto.

**Recuento final por proceso:** votos `COUNTABLE` en la urna = 3 (los dos de la interfaz y el de la API) y ninguno más.

## Criterio de aceptación (no se cambia después de medir)

RNF-7 se **acepta** si se cumplen a, b, c y d en los 8 recorridos por la interfaz (4 papeletas × 2 tamaños), las
selecciones no válidas por la API dan 400 sin gastar el token en las 4 papeletas, y cada proceso termina con 3 votos
`COUNTABLE`. Cualquier voto registrado sin pasar por el resumen y la confirmación, o con una selección no válida, lo
**rechaza**.

**Ejecución no válida (se repite con un `RNF7_RUN` nuevo y se informa también):** un servicio que no es el del commit
anotado; cambios sin confirmar en `backend/` o `frontend/src/`; un votante que ya había votado; el proceso que no abre.

## Condiciones

1. Commit anotado; sin cambios sin confirmar en `backend/` ni en `frontend/src/`.
2. Servicios arrancados con `.\scripts\dev\start-services.ps1 -Build` (sin `-NoRateLimit`) y frontend con `npm start`
   en `http://localhost:4200` (sirve el código actual; si se cambió algo del frontend, reiniciarlo).
3. Organización `SEC` y cuatro procesos nuevos por ejecución.
4. Solo datos sintéticos (`rnf7-N-…@verivoto.test`). El script no imprime ni guarda tokens, códigos, enlaces ni
   recibos; las opciones que elige son de votantes sintéticos y solo se guarda si cada paso cumple.

## Cómo se ejecuta (desde la raíz del repositorio)

```powershell
# stack y servicios como en RNF-12; además, en otra ventana: cd frontend; npm start
git rev-parse --short HEAD          # anotar
$env:DEMO_PASSWORD = '<contraseña de gestión>'
$env:RNF7_RUN = '1'
node scripts/evaluation/rnf7-papeleta.mjs
```

Unos 5 minutos. Guarda `docs/evaluation/resultados-rnf7/rnf7-ejecucion-N.json` y, si un paso falla, una captura de
esa pantalla en la misma carpeta.

## Registro de ejecuciones

| Ejecución | Fecha | Commit | Procesos | Interfaz (8 recorridos: a / b / c / d) | API (4 papeletas) | COUNTABLE por proceso | Válida | Decisión |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 01/12/2026 11:38–11:41 | `1918e18` | #34–#37 | 8 de 8 (a, b, c y d cumplen en todos) | 4 de 4 (todas las no válidas 400; después, 201) | 3 / 3 / 3 / 3; ningún otro estado | Sí | **ACEPTADO** |
