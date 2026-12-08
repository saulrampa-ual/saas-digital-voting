# Preguntas para la reunión con el tutor (Javier Criado)

Preparado el 20/11/2026 y actualizado el 27/11/2026 y el 02/12/2026 (reunión por videoconferencia el viernes 04/12/2026 a las 12:00, pendiente de que el tutor confirme). Base: `docs/ai/PLAN.md` (preguntas Q-01 a Q-13 y sección 9), `docs/ai/PROGRESS.md`,
`docs/ai/IMPROVEMENTS.md`, la memoria y el correo enviado al tutor el 13/11/2026.

## Cómo usar este documento

- **Actualización (24/11/2026):** se decidió enviar un correo nuevo (fuera del hilo) con el estado y las preguntas 1–8, y un resumen de cambios en PDF. La regla siguiente queda sustituida.
- ~~**No mandar más correos.**~~ El tutor tiene pendiente el correo del 13/11/2026 (estado del prototipo y de las
  evaluaciones, propuesta de casos de uso en tabla, diagramas de casos de uso simplificados y petición de reunión).
  Si se le escriben correos nuevos encima, el hilo se pierde. Se espera a que responda a ese y en la reunión se hacen
  estas preguntas.
- Cada pregunta lleva un **contexto** (qué se hizo y por qué se pregunta), un **ejemplo** (qué cambia en la memoria
  según la respuesta) y la **propuesta** del autor, para que el tutor pueda contestar rápido aunque no recuerde el
  detalle.
- Durante la reunión, anotar la respuesta en la columna «Respuesta» de la tabla de resumen y, después, pasarla a
  `PLAN.md` (y a `DECISIONS.md` si cierra una decisión).

## Cambios desde el 30/11/2026 (reunión por videoconferencia, viernes 04/12/2026 a las 12:00)

- **Correo enviado al tutor (30/11):** estado y preguntas 1–7 del correo (equivalen a las 1–4, 6–8 de este documento).
  Respondió el 02/12 proponiendo videoconferencia el jueves 03/12 a las 11:00 o el viernes 04/12 a las 12:00.
- **Evaluación de los Must de extremo a extremo** (plan `docs/evaluation/plan-must-parciales.md`): con el stack local
  completo, protocolo con el criterio fijado antes de medir y comprobación de la versión que responde.
  **Aceptados: RNF-7** (01/12, cuatro papeletas), **RNF-12** (01/12, 5 × 20 envíos simultáneos) y **RNF-13** (02/12).
  **RNF-15** (02/12, ejecución 2; la 1 se repitió por validez). Quedan RNF-11, RNF-14 y RNF-16. Con esto, **7 de 10
  Must aceptados** (RNF-1, 3, 6, 7, 12, 13 y 15).
- **Dos fallos reales encontrados por las pruebas de RNF-13 y corregidos** (aprobados por el autor): IMP-85 (D-66,
  los textos de la pregunta y de las opciones no entraban en la huella de la papeleta; cambiarlos en la base no se
  detectaba) e IMP-86 (D-67, el rol de la base de datos de identity podía desactivar la protección del registro de
  acciones). Se informa el resultado antes y después de cada corrección.
- **Límites declarados antes de medir:** L1 (cambiar la opción de un voto antes del escrutinio no se detecta), L2
  (reescritura completa de la cadena antes de publicar la huella final) y L3 (un superusuario de PostgreSQL puede editar
  el registro de acciones).
- **Preguntas nuevas: 14–16** (abajo).

## 14. Evaluación de los Must y fallos corregidos

**Contexto.** Siete Must aceptados con pruebas de extremo a extremo; dos fallos encontrados y corregidos (IMP-85,
IMP-86), con la serie anterior a la corrección conservada.

**Preguntas.** ¿Le parece bien presentar en la memoria el resultado «no se cumple en la versión X; con la corrección,
se cumple», como se hizo con H1c? ¿Acepta los límites L1–L3 declarados?

**Propuesta.** Sí a ambas: es lo que hace creíble la evaluación (OE5).

## 15. RNF-14: HTTPS sin despliegue

**Contexto.** RNF-14 pide HTTPS; el TFM solo se ejecuta en local. Opción A: TLS local en el gateway y Keycloak con un
certificado propio y una prueba de que por HTTP no se sirven datos. Opción B: dejar HTTPS ligado al despliegue
(IMP-32) y RNF-14 en «evidencia parcial».

**Pregunta.** ¿Cuál prefiere?

**Propuesta.** A, si hay tiempo (unas 4 horas); si no, B, declarado como limitación.

## 16. Lo que queda hasta la entrega

**Contexto.** Faltan RNF-11 (prueba de no correlación), RNF-14 y RNF-16 (inventario de datos
personales y borrado de extremo a extremo), y después la revisión editorial de la memoria (C4) y la defensa.

**Pregunta.** ¿Hay algo de esta lista que prefiera recortar o priorizar?

## Cambios desde el 22/11/2026

- **M3 hecha (27/11):** revisión heurística de Nielsen con dos evaluadores por separado (el autor y un compañero del
  máster que no participó en el desarrollo), sobre la versión `41140b0`. 11 problemas tras juntar las hojas (10 de
  gravedad 1 y 1 de gravedad 2), ninguno de gravedad 3 o 4: **RNF-8, RNF-9 y RNF-10 pasan a «Aceptado»** en la
  tabla 13.2. Detalle en `docs/evaluation/revision-heuristica/consolidado.md`. La pregunta 10 cambia: ya no pide
  permiso, sino que confirme cómo se presenta.
- **Correcciones de M3 aplicadas después de la revisión** (IMP-56, IMP-74, IMP-75, IMP-78 a IMP-82), con
  `mvnw clean verify` en verde y las pruebas del frontend (262) y de accesibilidad en verde. Commits `9acbfa0`,
  `ae632e9` y `10ef702` en `dev`.
- **Reunión:** el lunes 30/11/2026 por la tarde (Q-10).

## Cambios desde el 20/11/2026

- **M1 hecha (22/11):** H1a aceptada con el Narrador tras corregir el contraste de foco. La pregunta 7 ya no pide
  «llevar el resultado», sino confirmar el lector y la corrección previa. Se añade la limitación a la pregunta 9.
- **Cifras finales de pruebas (22/11):** 175 de backend y 259 de frontend (87,8 % de líneas, no «unos 91 %»).
- **M6b con commit** (`e87aed8`, 20/11) y todo subido a `origin/dev` (`47f0134`).
- El texto de limitaciones del SSO (pregunta 4) está en `conclusiones.tex` **como comentario** (23/11): si lo aprueba,
  basta con quitar los `%`.

## Resumen (por orden de prioridad)

| N.º | Tema | Qué se le pide | Bloquea | Respuesta |
| --- | --- | --- | --- | --- |
| 1 | Formato de los casos de uso en tabla | Aprobar el formato (RF-01 y RF-09 ya convertidos) | Convertir el resto de CU en la memoria || Aprobado; añadir también los requisitos de información en tabla (04/12). |
| 2 | Diagramas de casos de uso simplificados | Aprobar los de gestión y votación | Incluirlos en la memoria || No tal cual: monigotes, casos específicos por rol y herencia; hacerlos en PlantUML (04/12). |
| 3 | Prioridades MoSCoW de los RNF (Q-13) | Confirmar o cambiar la tabla 7.1 | Quitar los asteriscos de la tabla 7.1 || Decide el autor; se mantienen (04/12). |
| 4 | SSO con cuentas `@inlumine.ual.es` (M6/A9) | Aceptar que quede como trabajo futuro | Quitar el comentario del texto de limitaciones (ya escrito) y tabla de RF || Trabajo futuro por ahora; Javi pregunta a Paco por un entorno de prueba (04/12). |
| 5 | Identificador institucional oculto (M6b) | Confirmar que es correcto no mostrarlo | Ninguno (aplicado, `e87aed8`) || No se trató; se mantiene como está (04/12). |
| 6 | H1c rechazada (prueba de carga) | Aceptar el resultado documentado; no bajar a 200 sin cambiar RNF-17 (opciones A, B, C) | Conclusiones y defensa || Intentar mejorarlo cuando esté lo prioritario y documentar toda la traza (04/12). |
| 7 | H1a (accesibilidad manual) | Confirmar la aceptación con el Narrador y la corrección previa | Tabla 13.1 y conclusiones || No se trató; el autor mantiene la corrección previa y el Narrador (04/12). |
| 8 | Alcance final del MVP | Confirmar lo que queda fuera | Tablas 1.1 y 4.3 || Sin objeciones; objetivos del anteproyecto cubiertos. Alcance cerrado (04/12). |
| 9 | Limitaciones de las sesiones de usabilidad | Aceptar cómo están descritas | Capítulo 13 || No se trató; se mantienen (04/12). |
| 10 | Revisión heurística (M3), hecha | Confirmar que vale con un compañero como segundo evaluador y cómo se declara que el primero es el autor | Tabla 13.2 (ya actualizada) || No se trató; se mantiene como está (04/12). |
| 11 | Entrega al director y entrega oficial | Fechas y qué se entrega | Calendario final || Revisa del 14 al 18/12; sin contacto del 23/12 al 07/01 (04/12). |
| 12 | Defensa | Plantilla, demo y formato | Presentación || Presencial; sin plantilla; demo en vivo con el tribunal votando + vídeo de respaldo; 25–30 min (04/12). |
| 13 | Próximas revisiones (Q-10) | Cuándo y qué quiere ver | Calendario de C4 || Semana del 14 al 18/12; mandarle las diapositivas antes; ensayo online tras depositar la memoria (04/12). |
| 14 | Must evaluados y fallos corregidos (nueva) | Presentar antes/después y aceptar L1–L3 | Capítulo 13 | No se trató; el autor lo presenta así (04/12). |
| 15 | RNF-14: HTTPS sin despliegue (nueva) | Opción A (TLS local) o B (limitación) | Tabla 13.2 | No se trató; el autor elige B: limitación, ligado al despliegue (04/12). |
| 16 | Lo que queda hasta la entrega (nueva) | Recortar o priorizar | Calendario | Se sigue con RNF-11, RNF-16 y RNF-14 (sin HTTPS) y la defensa (04/12). |

---

## 1. Formato de los casos de uso en tabla

**Contexto.** El tutor pidió (13/11/2026) los casos de uso en formato tabla. Se preparó una plantilla
(`preambulo_cu.tex`) y un script (`scripts/memoria/cu-a-tabla.mjs`) que convierte las fichas de la especificación.
Como ejemplo, solo están convertidos **RF-01** y **RF-09**; el resto se convierte cuando el formato esté aprobado,
para no rehacer todos los casos dos veces.

**Ejemplo.** Una tabla por caso de uso con las filas: identificador, nombre, actor, precondición, flujo principal
(pasos numerados), flujos alternativos, postcondición y requisitos relacionados. En RF-09 («Emitir voto») el flujo
principal va desde «el votante abre su enlace» hasta «recibe el recibo».

**Pregunta.** ¿Le vale este formato para todos los casos de uso? ¿Quiere añadir o quitar alguna fila (por ejemplo,
«frecuencia» o «requisitos no funcionales»)?

**Propuesta.** Aprobar el formato actual y convertir el resto con el script.

## 2. Diagramas de casos de uso simplificados

**Contexto.** En la reunión del 21/10/2026 pidió un actor genérico del que hereden los roles. Además de la figura que
ya está en la memoria, se prepararon dos diagramas más sencillos, uno de **gestión** y otro de **votación**
(`Figuras/diagramas/dcu_gestion.tex`, `dcu_votacion.tex`, con un estilo común en `dcu_estilo.tex`). **No están
incluidos en la memoria** hasta que los vea.

**Ejemplo.** En el de gestión, «Persona de gestión» es el actor genérico (iniciar sesión, consultar procesos) y de él
heredan Superadministrador, Administrador, Gestor de censo y Auditor, cada uno con sus casos propios. En el de
votación solo aparecen el Votante y sus casos (acceder, votar, comprobar el recibo, ver el resultado).

**Pregunta.** ¿Sustituyen a la figura actual, se añaden junto a ella o prefiere dejar solo la actual?

**Propuesta.** Sustituir la figura actual por los dos diagramas simplificados, que se leen mejor en una página.

## 3. Prioridades MoSCoW de los requisitos no funcionales (Q-13)

**Contexto.** La especificación no daba prioridad a los RNF. Para poder decir en la memoria cuáles son
imprescindibles, se propuso una prioridad MoSCoW en la **tabla 7.1**, marcada con asterisco hasta que la confirme.

**Ejemplo.** La propuesta es:

- **Must:** RNF-1 (accesibilidad), RNF-3 (uso del votante), RNF-6 (claridad de la verificación), RNF-7 (prevención de
  errores) y RNF-11 a RNF-16 (secreto, unicidad, integridad, seguridad de acceso, aislamiento y protección de datos).
- **Should:** RNF-2 (adaptable y navegadores), RNF-4 (uso del administrador), RNF-5 (idiomas), RNF-8 a RNF-10
  (mensajes, orientación y consistencia) y RNF-17 (rendimiento).
- **Could:** RNF-18 (PWA instalable).

Si confirma, se quitan los asteriscos. Si cambia alguno (por ejemplo, RNF-17 a Must), cambia también la lectura de la
tabla 13.2: H1c rechazada pasaría a ser un requisito imprescindible no cumplido.

**Pregunta.** ¿Confirma estas prioridades o quiere cambiar alguna?

**Propuesta.** Confirmar la propuesta tal como está.

## 4. SSO con cuentas `@inlumine.ual.es` (M6/A9)

**Contexto.** El inicio de sesión con cuenta institucional está **implementado**: para el votante (RF-05b) existe el
flujo completo con Keycloak, y para gestión (RF-05a) está preparado el paso del flujo de Keycloak. Pero **no se ha
podido probar con un proveedor real**, porque hacen falta cuentas `@inlumine.ual.es` y la configuración institucional
del proveedor de identidad de la UAL, a las que no hay acceso en esta fase. Por eso:

- la opción «Cuenta institucional» está **oculta en la consola** (se puede volver a activar con un solo valor de
  configuración);
- RF-05a sigue como «parcial» en la trazabilidad;
- queda como **trabajo futuro (P9)** para cuando haya acceso.

**Ejemplo.** En el capítulo de limitaciones se añadiría: «El inicio de sesión con cuenta institucional (RF-05a y
RF-05b) está implementado, pero no se ha podido probar con un proveedor real: requiere cuentas @inlumine.ual.es y una
configuración institucional no disponibles en este trabajo. Por ello la opción no se ofrece en la consola de esta
versión y su prueba queda como trabajo futuro».

**Pregunta.** ¿Le parece bien dejarlo así, como trabajo futuro? ¿Sabe si la universidad facilita un proveedor de
prueba o cuentas para TFM, o lo dejamos fuera?

**Propuesta.** Dejarlo como trabajo futuro con el texto anterior (ya escrito como comentario en `conclusiones.tex`; se activa tras su respuesta).

## 5. Identificador institucional oculto en la consola (M6b)

**Contexto.** El censo guarda un «identificador institucional» opcional (por ejemplo, el código de estudiante). Se
decidió que **la persona que usa la consola no lo vea**: ya no aparece en la tabla del censo, en el formulario, en la
plantilla Excel ni en la búsqueda de privacidad. El dato **se conserva** en el censo y en el backend, porque lo usan
la importación (detección de duplicados) y la exportación de datos personales del RGPD (derecho de acceso), que lo
sigue incluyendo.

**Ejemplo.** Si una persona pide sus datos (RF-18), el fichero exportado sí lleva su identificador institucional,
porque es un dato suyo; pero el gestor del censo no lo ve en pantalla.

**Pregunta.** ¿Está de acuerdo con este criterio, sobre todo con mantenerlo en la exportación del RGPD?

**Propuesta.** Mantenerlo así (ya aplicado, commit `e87aed8` del 20/11/2026).

## 6. H1c rechazada: prueba de carga

**Contexto.** H1c pide que, con 500 usuarios simultáneos, el p95 de la emisión del voto esté por debajo de 2 segundos.
Se midió en **tres versiones** del sistema, en local:

| Serie | Fecha | Cambio | Resultado |
| --- | --- | --- | --- |
| A | 11/11/2026 | Versión inicial | p95 entre 2,4 y 4,9 s |
| B | 19/11/2026 | Colas de conexión ampliadas | p95 7,2 s; 339 de 500 votos aceptados |
| C | 19/11/2026 | Confirmación de votos por grupos (IMP-64) | Unos 55 votos por segundo; 17 de 500 por debajo de 2 s |

En las tres la cadena de huellas quedó íntegra y no hubo votos duplicados: el sistema es correcto, pero no rápido
con esa carga en un portátil. H1c queda **rechazada** y documentada como limitación y trabajo futuro. El anteproyecto
(OE5) pide hacer la prueba y documentar también los criterios no alcanzados, así que el objetivo se cumple.

**Ejemplo.** En la defensa se diría: «H1c se rechazó en las tres versiones evaluadas; la integridad se mantuvo; el
límite está repartido por la cadena de servicios y perfilarlo es trabajo futuro».

**¿Se puede bajar H1c a 200 usuarios?** No sin cambiar el requisito. Los 500 usuarios salen de RNF-17 en la
especificación y de la hipótesis H1c de la memoria, y se fijaron antes de medir. Cambiar la cifra después de ver el
resultado sería mover el criterio para aprobar. La especificación dice que los valores de RNF-17 «son propuestos y
deberán validarse con el cliente», así que el único que puede cambiar la cifra es él, y aun así H1c con 500 seguiría
rechazada en las tres series. Hay tres opciones:

| Opción | Qué se hace | Qué dice la memoria |
| --- | --- | --- |
| A (propuesta) | Nada más | H1c rechazada con 500, como está |
| B | Una medición **complementaria** con 50, 100 y 200 usuarios, con las reglas escritas antes de medir | H1c sigue rechazada; se añade hasta qué carga cumple el sistema en este equipo, como dato para el trabajo futuro |
| C | Él cambia RNF-17 a 200 como «cliente» y se mide una H1c nueva | Cambio de requisito posterior a la medición, declarado como tal; la H1c con 500 sigue rechazada |

Con las cifras de la serie C (unos 55 votos por segundo y unos 0,6 s por voto aislado), en 2 segundos el sistema
atiende del orden de 100 votos, así que es probable que **200 simultáneos tampoco cumplan**. Es una estimación, no una
medida: solo la opción B lo diría con datos.

**Pregunta.** ¿Le parece suficiente documentarlo así (A) o prefiere la medición complementaria (B)? IMP-64 (confirmación por grupos) estaba anotada como «requiere aprobación del tutor»: ¿la
mantenemos en el código? No mejoró H1c, pero corrige un caso raro en el que un fallo de red podía permitir un segundo
voto.

**Propuesta.** Cerrar H1c como rechazada y mantener IMP-64 por la corrección del caso del commit ambiguo.

## 7. H1a: revisión manual de accesibilidad

**Contexto.** El criterio que él validó (D-49) tiene dos partes: (1) cero incumplimientos críticos o serios con axe,
que **se cumple** (212 comprobaciones en Chrome, Firefox y WebKit), y (2) una revisión manual con teclado y lector de
pantalla sin bloqueos. La parte manual no se pudo hacer el 08/11 porque NVDA no leía la página en el equipo del autor.
El guion se adaptó al **Narrador de Windows** y la revisión (M1) se hizo el **22/11/2026** en Chrome con la demo
sintética: 39 de 39 comprobaciones obligatorias, **0 bloqueos** y 2 incidencias menores (las casillas del código se
anuncian como «Input 1 of 6», en inglés, y la cuenta atrás para pedir otro código se lee cada segundo). Los botones
verdes bajaban de 5,26:1 a **3,32:1** de contraste al recibir el foco (mínimo 4,5:1). Según el guion, se corrigió antes de
decidir (hoja de estilos global, sin la capa blanca de Ionic y con contorno de 3 px) y, medido de nuevo, quedan en 5,26:1.
Con eso, H1a figura como **aceptada** en la memoria.

**Ejemplo.** Si no le vale el Narrador, H1a volvería a «sin decisión» hasta repetir la revisión con NVDA. Si no le vale
corregir el contraste antes de decidir, H1a quedaría **rechazada** en la versión inicial y aceptada en la corregida.

**Pregunta.** ¿Le vale el Narrador como lector de pantalla para cumplir el criterio, en lugar de NVDA? ¿Y le parece
correcto corregir el contraste y volver a medir antes de decidir, como prevé el guion?

**Propuesta.** Aceptar el Narrador, que es el lector incluido en Windows 11, y la corrección previa, porque el guion lo
prevé y el criterio no se ha relajado.

## 8. Alcance final del MVP

**Contexto.** En el correo del 13/11 se le pidió una reunión para revisar el alcance final. Lo que queda **fuera de
esta versión** y cómo está anotado:

- **RF-11 (cambiar el voto):** *Won't* en la tabla 4.3 (D-03, confirmado por correo el 30/10/2026); se conserva el
  identificador por trazabilidad.
- **RF-22 y RF-23:** fuera del MVP, trabajo futuro, sin evaluar (notas en la tabla 1.1).
- **Webhooks y SMS:** fuera del MVP.
- **Despliegue:** no hay; el TFM se ejecuta y se evalúa en local con datos sintéticos (D-53).
- **OE5:** se añadió a la memoria para que coincida con el anteproyecto firmado.

**Ejemplo.** En la tabla 4.3, RF-11 aparece como «Won't (fuera de esta versión)» y en las conclusiones como trabajo
futuro.

**Pregunta.** ¿Está de acuerdo con este alcance final? ¿Falta algo del anteproyecto que crea que se debe cubrir?

**Propuesta.** Cerrar el alcance tal como está.

## 9. Limitaciones de las sesiones de usabilidad

**Contexto.** H1b (votantes, 09/11) y RNF-4 (administradores, 13/11) se aceptaron con 5 participantes cada una. Hay
limitaciones que la memoria ya declara:

- con 5 personas la evidencia es **descriptiva**, sin estadística;
- en RNF-4 los tiempos se anotaron **redondeados al minuto** (todos entre 2 y 4 minutos, con el límite en 10);
- las sesiones RNF-4 fueron **online**, por túnel a un entorno local, con documentación permitida (D-55);
- los participantes son conocidos del autor;
- **(nueva, 22/11)** la aceptación de H1a se apoya en **un solo lector de pantalla** (Narrador) y **un navegador**
  (Chrome), con la revisión hecha por el autor y no por personas que usan lector de pantalla; 3 de las 11
  comprobaciones recomendadas (V5-01, C3E-01 y SSO-01) quedaron sin revisar porque la demo no reproduce esos estados
  (eran 8 el 22/11; 5 se revisaron el 24/11).

**Ejemplo.** En el capítulo 13: «Los tiempos de RNF-4 están redondeados al minuto; como todos están muy por debajo
del límite, el redondeo no cambia la decisión».

**Pregunta.** ¿Le parecen suficientes estas limitaciones o quiere que se añada alguna más?

**Propuesta.** Mantenerlas como están.

## 10. Revisión heurística (M3), hecha el 27/11/2026

**Contexto.** RNF-8, RNF-9 y RNF-10 (mensajes, orientación y consistencia) no tenían evaluación propia. El 27/11/2026
se hizo la revisión heurística de Nielsen (`docs/evaluation/revision-heuristica/`): **dos evaluadores por separado**,
el autor (E1) y un compañero del máster que no participó en el desarrollo (E2), cada uno con su propia demo, 15
pruebas del votante (a 360 y 1280 px) y 11 de la consola, sobre la versión `41140b0`.

**Resultado.** Tras juntar las hojas quedan 11 problemas distintos (2 de E1 y 9 de E2), 10 de gravedad 1 y 1 de
gravedad 2 (correos cortados en el censo en el móvil); **ninguno de gravedad 3 o 4**. Ninguno de los dos anotó
mensajes de error poco claros ni pantallas del votante sin el paso o el estado. Con el cronometraje del 25/11 (16
acciones, primera señal en 35 ms o menos), RNF-8, RNF-9 y RNF-10 quedan **aceptados**. Los 11 problemas se corrigieron
después, con la decisión ya tomada sobre `41140b0`.

**Ejemplo.** En la tabla 13.2 la fila de RNF-10 dice «dos evaluadores por separado, … ninguno de gravedad alta. Uno de
los evaluadores es el autor y conoce la interfaz». Si prefiere otra redacción o un tercer evaluador, solo cambia esa
fila y la consolidación.

**Preguntas.**

- ¿Le vale un compañero del máster como segundo evaluador, sin nombrarlo en la memoria?
- ¿Basta con declarar como limitación que el primer evaluador es el autor y que dos es el mínimo (Nielsen recomienda
  de tres a cinco)?

**Propuesta.** Dejarlo como está: dos evaluadores, limitación declarada en la tabla 13.2 y en la consolidación.

## 11. Entrega al director y entrega oficial

**Contexto.** El calendario de la memoria (Gantt) prevé la **entrega al director el 18/01/2027** y la **entrega
oficial el 27/01/2027**, con el código congelado desde el 15/01/2027.

**Ejemplo.** El 18/01 se le enviaría el PDF de la memoria y la etiqueta del repositorio con la versión entregada;
del 18 al 27/01 se aplicarían sus correcciones.

**Preguntas.**

- ¿Le valen esas fechas o necesita la memoria antes para revisarla con calma?
- ¿Qué se entrega además del PDF: anexos, enlace al repositorio con una etiqueta, un vídeo de demostración?
- ¿El repositorio debe seguir público o privado después de la entrega?

**Propuesta.** Mantener las fechas y entregar PDF, anexos y enlace a la etiqueta del repositorio.

## 12. Defensa

**Contexto.** La exposición dura 15 minutos (confirmado por él el 17/11). La presentación está preparada en el
repositorio (`Presentacion-TFM/`, con guion y posibles preguntas), en una carpeta propia por si cambia la plantilla de
la universidad.

**Ejemplo.** Una demostración en vivo puede fallar por el entorno local; un vídeo de 1–2 minutos del flujo del votante
y de la verificación del resultado evita ese riesgo.

**Preguntas.**

- ¿Hay que usar una plantilla oficial de la UAL para las diapositivas?
- ¿Es mejor una demo en vivo, un vídeo grabado o solo capturas?
- ¿Cuándo se sabrán la fecha y el tribunal? ¿Le gustaría ver un ensayo de la defensa antes?

**Propuesta.** Plantilla actual salvo que exista una obligatoria; vídeo corto en lugar de demo en vivo; un ensayo con
él a mediados de enero.

## 13. Próximas revisiones (Q-10)

**Contexto.** Desde el 03/11 se espera su indicación sobre la siguiente revisión. Lo que queda por hacer es sobre todo
la revisión editorial y visual de la memoria (C4) y la defensa.

**Pregunta.** ¿Con qué frecuencia quiere revisar la memoria hasta enero y en qué formato (PDF por correo, revisión en
el repositorio, reunión)?

**Propuesta.** Una revisión del PDF completo a mediados de diciembre y otra antes del 18/01/2027.

---

## Para llevar a la reunión

- [ ] El PDF de la memoria actualizado (recompilado el 22/11/2026, 97 páginas, con la tabla 13.2, OE5 y H1a aceptada).
- [x] El resultado de M1 (hecho el 22/11: 39 de 39 obligatorias, 0 bloqueos; hojas en
      `docs/evaluation/accesibilidad-manual-*.csv`).
- [ ] Los ejemplos de casos de uso en tabla (RF-01 y RF-09) y los dos diagramas simplificados, compilados.
- [ ] La demo UAL arrancada en local, por si quiere ver la consola o el flujo del votante (`docs/evaluation/simulacion-tutor.md`).
- [x] Cifras actuales de pruebas (22/11): backend 175 pruebas (cobertura de líneas 44,9–90,3 % por servicio, 59,7 %
      en conjunto); frontend 259 pruebas y 87,8 % de líneas; E2E de accesibilidad 100 de 100 tras la corrección.
- [x] El resultado de M3 (27/11: RNF-8, 9 y 10 aceptados; `revision-heuristica/consolidado.md` y las dos hojas).
- [ ] Este documento, para anotar las respuestas.

## Después de la reunión

1. Anotar cada respuesta en la tabla de resumen.
2. Pasarlas a `docs/ai/PLAN.md` (Q-10, Q-13 y sección 9) y, si cierran una decisión, a `docs/ai/DECISIONS.md`.
3. Aplicar los cambios en la memoria (tabla 7.1, casos de uso, diagramas, limitaciones).
