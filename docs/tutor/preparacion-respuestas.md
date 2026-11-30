# Preparación de las respuestas del tutor (reunión del 30/11/2026)

Preparado el 30/11/2026, antes de la reunión. Complementa `preguntas-reunion.md`: para cada pregunta que pueda cambiar
la memoria, indica **qué se toca y con qué texto** según lo que responda el tutor. Nada de lo que hay aquí está
aplicado en la memoria; se aplica después de la reunión, solo lo que corresponda a sus respuestas.

Las preguntas 1, 2, 5, 8, 12 y 13 no necesitan preparación (la 1 ya está hecha: los 19 casos de uso están en tabla
en el PDF del 28/11; la 2 se resuelve con `\dcunuevotrue` en `main.tex`; la 5 y la 8 están aplicadas). El vídeo de
la defensa (pregunta 12) queda aplazado por decisión del autor.

---

## Pregunta 3 · Prioridades MoSCoW (Q-13)

**Si confirma la propuesta.** Quitar el asterisco de las prioridades y cambiar la nota:

- `rnf_iso25010.tex` (tabla 7.1): `Must*` → `Must`, `Should*` → `Should` en RNF-1 a RNF-17.
- `rnf_iso25010.tex`, nota bajo la tabla. Sustituir «El asterisco indica una prioridad propuesta por la memoria, con el
  mismo criterio que en los requisitos funcionales y pendiente de confirmar con el tutor: Must para…» por:

  > La especificación solo fija la prioridad de RNF-18 (Could). Las demás prioridades las propuso esta memoria y las
  > confirmó el tutor el 30/11/2026: Must para las garantías del voto (secreto, unicidad, integridad, acceso,
  > aislamiento y protección de datos), la accesibilidad y la comprensión del voto, y Should para lo que mejora la
  > experiencia o el rendimiento sin impedir el uso del MVP. […]

- Comprobar antes si los asteriscos de los **requisitos funcionales** (tabla 4.3, `contenido1.tex`, notas de las líneas
  453 y 520) son la misma pregunta o tienen otra confirmación pendiente: la pregunta 3 solo cubre los RNF.

**Si pasa RNF-17 a Must.** Además de lo anterior:

- Tabla 7.1 y tabla 13.2 (`evaluacion_resultados.tex`, fila RNF-17): `Should` → `Must`.
- `evaluacion_resultados.tex`, resumen tras la tabla 13.2 (frase «En resumen, de los diez requisitos Must…»):

  > En resumen, de los once requisitos Must, tres están aceptados con su criterio (RNF-1, RNF-3 y RNF-6), siete tienen
  > evidencia parcial y uno no se cumple: RNF-17, cuyo criterio (H1c) se rechazó en las tres versiones evaluadas. Es el
  > único requisito imprescindible no alcanzado en esta entrega; el resultado se documenta como pide OE5 y su mejora
  > queda como trabajo futuro. Entre los Should, RNF-2, RNF-4, RNF-8, RNF-9 y RNF-10 están aceptados, y RNF-18 (Could)
  > está aceptado.

- `conclusiones.tex`, sección de limitaciones (donde se habla de H1c): añadir «RNF-17 es un requisito Must, por lo que
  el MVP no cumple en este equipo todos sus requisitos imprescindibles».
- Preparar la respuesta para el tribunal en `Presentacion-TFM/preguntas.md` («¿por qué entregáis con un Must no
  cumplido?»).

> **Error detectado al preparar esto (independiente de la respuesta):** la frase actual dice «de los diez requisitos
> Must, dos están aceptados con su criterio (RNF-3 y RNF-6) y los ocho restantes tienen evidencia parcial», pero en
> la propia tabla 13.2 RNF-1 figura como «Aceptado (H1a)». Con la tabla actual son **tres** aceptados (RNF-1, RNF-3 y
> RNF-6) y **siete** con evidencia parcial. Hay que corregirlo responda lo que responda.

---

## Pregunta 4 · SSO con cuentas `@inlumine.ual.es`

**Si acepta dejarlo como trabajo futuro.**

- `conclusiones.tex`, líneas 95–101: borrar las dos líneas `% [PENDIENTE DEL TUTOR]…` y quitar el `% ` de las cinco
  líneas del párrafo.
- `docs/ai/TRACEABILITY.md`, fila RF-05a. Estado y evidencia:

  > Parcial: implementado (paso del flujo de Keycloak por organización), sin probar con un proveedor real; opción
  > oculta en la consola (`features.institutionalSso = false`). Trabajo futuro (P9), aceptado por el tutor el 30/11/2026.

  Fila RF-05b: añadir «sin probar con el proveedor de identidad de la UAL; probado con el Keycloak local».
- `especificacion_detallada.tex`, «Estado en el MVP» de RF-05 (tabla 6.5): añadir la misma frase que en conclusiones,
  resumida: «La cuenta institucional está implementada, pero no se ha probado con un proveedor real; la consola de
  esta versión no ofrece la opción (trabajo futuro)».
- `docs/ai/DECISIONS.md`: nueva decisión D-xx con la respuesta.

**Si la universidad facilita un proveedor de prueba o cuentas.** No se toca la memoria todavía: se reabre M6/A9
(sección 2b de `PLAN.md`) y se planifica la prueba en la semana del 7–20/12/2026, como prevé el calendario.

**Si prefiere dejarlo fuera (no implementado).** Habría que decidir si se quita el código; no se hace sin una
decisión explícita del autor.

---

## Pregunta 6 · H1c rechazada

**Opción A (propuesta).** No cambia nada. Solo se anota la respuesta (y la de IMP-64) en `DECISIONS.md`.

**Opción B · Medición complementaria con 50, 100 y 200 usuarios.** Protocolo fijado **antes** de medir (30/11/2026).
No ejecutar hasta que el tutor la pida.

1. **Qué es.** Una medición complementaria, no una hipótesis nueva: H1c sigue rechazada con 500 usuarios y no se
   reinterpreta. El objetivo es saber hasta qué carga cumple el sistema en este equipo, como dato para el trabajo
   futuro (IMP-57).
2. **Versión y entorno.** El mismo equipo y la misma configuración que la serie C (con IMP-64), compilada desde el
   commit en vigor el día de la medición, que se anota. `scripts/dev/start-services.ps1 -Build -NoRateLimit` y el *gateway*
   comprobado («Netty started on port 8000»). Mismo stack en Compose, sin otros programas pesados abiertos.
3. **Preparación.** `scripts/load/prepare-voting-tokens.mjs` con `LOAD_VOTERS` igual a la carga (50, 100 o 200) y un
   `LOAD_RUN` nuevo por ejecución (a partir del siguiente libre, por ejemplo 40). Tokens fuera del repositorio
   (`.local/load/`) y borrados al terminar.
4. **Ejecución.** `tests/load/voting.js` sin cambios, con `VUS` igual a la carga e `ITERATIONS=1` (todos a la vez, sin
   rampa, un voto cada uno). Primero una prueba de humo con 20 VU, que no cuenta. Después, de menor a mayor carga:
   tres ejecuciones con 50, tres con 100 y tres con 200.
5. **Criterio por carga** (la misma lectura estricta de la serie C, regla 4 de `carga.md`). Una ejecución cumple si
   al menos el 95 % de las peticiones (48 de 50, 95 de 100, 190 de 200) recibe respuesta en menos de 2 s. Una
   conexión rechazada cuenta como fuera del umbral. Una carga cumple si las tres ejecuciones cumplen.
6. **Qué se registra.** De cada ejecución: respuestas en menos de 2 s, p95 de k6, p95 y mediana de los `201`,
   conexiones rechazadas, `docker stats` y el resumen de k6 (`.local/load/k6-run-N.json`). Después de cada una:
   cadena íntegra (`scripts/load/check-load-run.mjs`) y votos en urna = votantes marcados.
7. **Descartes.** Una ejecución solo se descarta por las causas de entorno ya definidas en `carga.md`, y se dice cuál
   y por qué. No se repite una ejecución porque el resultado no guste.
8. **Cómo se informa.** «Mayor carga que cumple el criterio de 2 s en este equipo: N usuarios simultáneos (o
   ninguna de las medidas)». Va en la sección de H1c y en trabajo futuro, nunca en la tabla de hipótesis como
   aceptación. Si 50 ya no cumple, se dice así.
9. **Tiempo estimado.** Unos 10 minutos de preparación de tokens por ejecución y menos de 1 minuto de k6: unas 2 h
   en total para las 10 ejecuciones.

Con las cifras de la serie C (unos 55 votos por segundo, 0,6 s por voto aislado) lo esperable es que 50 cumpla y que
100 y 200 no. Es una estimación, no un resultado: no se escribe en la memoria.

**Opción C (cambia RNF-17 a 200).** Haría falta: cambio de requisito declarado en la especificación (RNF-17) como
posterior a la medición y decidido por el tutor como cliente; una H1c nueva (H1c′) en la tabla 13.1; y el mismo
protocolo que la opción B con solo 200 usuarios. La H1c con 500 se mantiene rechazada en la tabla.

**IMP-64.** Si dice que se mantiene, no se toca nada. Si dice que se quite, es un cambio en ballot-box que requiere
revisar el secreto del voto (`voting-secrecy-guard`) y repetir `mvnw verify`; se planifica aparte.

---

## Pregunta 7 · H1a con el Narrador

**Si acepta el Narrador y la corrección previa.** No cambia nada.

**Si no le vale el Narrador** (H1a vuelve a «sin decisión» hasta repetir con NVDA):

| Dónde | Qué cambia |
| --- | --- |
| `evaluacion_resultados.tex`, tabla 13.1 (fila H1a) y párrafo «H1a. ACEPTADA…» | «ACEPTADA» → «SIN DECISIÓN»: parte automática cumple; la revisión manual se hizo con el Narrador y queda por repetir con NVDA |
| `evaluacion_resultados.tex`, tabla 13.2 (fila RNF-1) | «Aceptado (H1a)» → «Evidencia parcial» (y el resumen pasa a dos Must aceptados) |
| `evaluacion_resultados.tex`, sección Validez («La aceptación de H1a se apoya…») | Reescribir como motivo de la falta de decisión |
| `conclusiones.tex`, líneas 30, 40 y 55 | Quitar «aceptó H1a»; OBJ-3/OE3 con la accesibilidad pendiente de la revisión con NVDA |
| `contenido1.tex`, línea 273 | Misma corrección |
| `resumentexto.tex` (líneas 23 y equivalente en inglés) y `resumen_contraportada.tex` | Quitar la aceptación de H1a |
| `Presentacion-TFM/presentacion.tex` (diapositivas 11 y 13) y `guion.md` | H1a sin decisión |

**Si no le vale corregir antes de decidir** (H1a rechazada en la versión inicial y aceptada en la corregida): solo
cambian la fila H1a de la tabla 13.1, el párrafo «H1a.» y la frase de conclusiones, que dirían «rechazada en la versión
del 22/11 (contraste con foco 3,32:1) y aceptada tras la corrección (5,26:1)». RNF-1 sigue aceptado.

---

## Pregunta 9 · Limitaciones de las sesiones de usabilidad

**Si las acepta.** No cambia nada.

**Si pide añadir alguna.** Todas las limitaciones de H1b, H1a y RNF-4 están en `evaluacion_resultados.tex`, sección
«Validez» (párrafos «La aceptación de H1a se apoya…» y «El resultado de RNF-4 tiene sus propias limitaciones…»), y su
resumen en `conclusiones.tex`, sección «Limitaciones y trabajo futuro». Se añade la frase en los dos sitios y, si
afecta a la decisión, en la fila de la tabla 13.1.

> **Corrección para la reunión:** `preguntas-reunion.md`, pregunta 9, dice que «8 de las 11 comprobaciones
> recomendadas quedaron sin revisar». Desde la repetición del 24/11 son **3 de 11** (V5-01, C3E-01 y SSO-01), que es lo
> que dice la memoria.

---

## Pregunta 10 · Revisión heurística (M3)

**Si le vale como está.** No cambia nada.

**Si quiere nombrar al segundo evaluador.** `evaluacion_resultados.tex`, fila RNF-10 de la tabla 13.2 (y RNF-8 y
RNF-9 si lo citan), y `docs/evaluation/revision-heuristica/consolidado.md`. Hace falta el permiso escrito del
compañero.

**Si pide un tercer evaluador.** RNF-8, RNF-9 y RNF-10 se mantienen aceptados sobre `41140b0` hasta que haya una
tercera hoja. La tercera persona evalúa la **misma versión** `41140b0` (no la corregida), con el mismo guion
(`guion-evaluador.md`) y `DEMO_SUFFIX=E3`; después se junta con las otras dos en `consolidado.md` y se actualizan la
tabla 13.2 y la limitación (tres evaluadores, uno de ellos el autor).

---

## Pregunta 11 · Entrega

**Lista de anexos propuesta** (a confirmar con el tutor):

| Anexo | Qué es | Dónde está |
| --- | --- | --- |
| Memoria | PDF final | `Plantilla-TFM-Informatica-UAL/main.pdf` |
| Presentación | PDF de las diapositivas | `Presentacion-TFM/presentacion.pdf` |
| Código fuente | Enlace al repositorio con la etiqueta de la versión entregada | GitHub, `saulrampa-ual/saas-digital-voting` (público o privado: pregunta 11) |
| Guía de despliegue local | Ya en el apéndice A.1 y en `docs/architecture/local-infrastructure.md` | Repositorio |
| Materiales de evaluación | Protocolos, hojas anonimizadas y resultados (H1a, H1b, H1c, RNF-4, M3) | `docs/evaluation/` |
| Consentimientos | Solo si los pide; contienen nombres y **no** van al repositorio | Fuera del repositorio |
| Vídeo de demostración | Aplazado (decisión del autor del 30/11) | — |

**Procedimiento de la etiqueta** (`v1.0-entrega`; los pasos con `git push` los ejecuta el autor):

1. Código congelado desde el 15/01/2027: solo cambios de la memoria a partir de esa fecha.
2. En `dev`: árbol limpio, `mvnw clean verify` y `npm run test:ci` en verde; recompilar la memoria y la presentación.
3. PR `dev` → `main` con `build` y `security` en verde, y fusión.
4. En `main` actualizado: `git tag -a v1.0-entrega -m "Versión entregada al director (18/01/2027)"` y
   `git push origin v1.0-entrega`.
5. Si hay correcciones del tutor entre el 18 y el 27/01, se repiten los pasos 2–4 con `v1.1-entrega-oficial` (no se
   mueve una etiqueta ya publicada).
6. Comprobar que el enlace de la etiqueta abre en una ventana privada (si el repositorio es público) o que el tribunal
   tiene acceso (si es privado).
