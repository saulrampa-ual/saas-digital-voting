# Acta de la reunión con el tutor · 04/12/2026 (12:00, videoconferencia, 1 h)

Fuente: grabación `2026-12-04 12-00-42.mp4` y su transcripción automática (Whisper small, con errores). Lo que la
transcripción no deja claro va marcado **(sin confirmar)** y está en la lista final de dudas.

## 1. Respuestas a las preguntas

| N.º | Tema | Respuesta del tutor |
| --- | --- | --- |
| 1 | Casos de uso en tabla | Formato **aprobado**. Pide además los **requisitos de información** en tabla, como en el documento de especificación de ejemplo que envió. *Hecho el 04/12: los 13 RI en tabla (Objetivos, Requisitos, Descripción, Datos específicos «Dato | Formato», Comentarios) con `scripts/memoria/ri-a-tabla.py`.* |
| 2 | Diagramas de casos de uso | **No aprobados tal cual.** Actores con monigote. La separación de funcionalidad por rol tiene que verse claramente: cada perfil (administrador, gestor de censo, auditor, superadministrador) con sus casos de uso específicos, con herencia de actores y, si hace falta, de casos de uso. Recomienda generarlos con **PlantUML** (textual, se reorganiza el layout fácilmente). | *Rehechos el 04/12 y ya en la memoria (figuras del capítulo «Diagrama de casos de uso», `\dcunuevotrue`): UML con monigotes, Administrador y Auditor como actores separados con sus casos propios, «Persona de gestión» solo con iniciar sesión, «include»/«extend» en discontinua. Generados por `scripts/memoria/dcu.py`; fuentes PlantUML equivalentes en `Figuras/diagramas/*.puml`.*
| 3 | Prioridades MoSCoW de los RNF | La decisión es **del autor**; se mantienen las de la tabla 7.1 (nota de la tabla actualizada). |
| 4 | SSO institucional | **Trabajo futuro**, explicando cómo se haría. Javi preguntó a Paco durante la reunión y parece que **sí hay un entorno de prueba**; queda pendiente de lo que le diga Paco. |
| 6 | H1c (carga) | Intentar solucionarlo (encolar los votos) **cuando esté lo más prioritario**, y dejar escrita en la memoria toda la traza de intentos: justifica el proceso de mejora y juega a favor. Por ahora puede quedarse como está. |
| 7 | H1a (Narrador) | No se trató en la reunión. Decisión del autor: corregir antes de decidir (contraste 3,32 → 5,26:1) y aceptar la prueba con el Narrador. |
| 8 | Alcance final | Objetivos del anteproyecto cumplidos; no hubo objeciones. Orden de las pruebas: el que mejor convenga según dependencias. |
| — | Fallos de integridad y límites (pregunta nueva 8) | **(no se trató)** |
| — | HTTPS (pregunta nueva 9) | **(no se trató)**; ver el despliegue de prueba (§3), que daría HTTPS. |
| 11 | Calendario | Javi de vacaciones del **23/12 al 07/01** (sin contacto). Revisará la semana del **14 al 18/12**; si no responde el 14 o 15, escribirle para recordárselo. Quiere tenerlo todo listo antes del 07/01. |
| 12 | Defensa | Ver §4. |

## 2. Cambios en la consola y en el votante (vistos en la demo)

1. **Primeros pasos**: los cuatro enlaces (Crear proceso, Ir a Procesos, Ir a Participación, Ir a Resultados) a la misma altura. *Hecho.*
2. **Crear proceso, paso 1**: «Cualquiera con el enlace público» se entendía como «cualquiera puede votar», y el paso 3 pedía censo. *Textos aclarados: la opción solo decide quién ve el resultado.*
3. **Crear proceso, paso 3 (Censo)**: añadir, sin salir del asistente, la opción de **escribir una lista de correos en un cuadro de texto** (una persona por línea, `correo, nombre`) en lugar de elegir un censo ya cargado. El administrador puede crear así un censo nuevo (IMP-87).
3b. **Enlace general para compartir por WhatsApp** (petición del autor tras la reunión): un enlace del proceso; el votante escribe su correo y, si está en el censo, recibe allí su enlace y su código (IMP-91).
4. **Limpiar los datos**: script de reinicio local con la demo UAL limpia y usuarios Tribunal 1–3 (IMP-88).
5. **Detalle del proceso**: las etiquetas «Pendiente / Actual / Hecho» a la misma altura y con más hueco bajo la fecha; la nota «Apertura y cierre son automáticos» separada del botón y que no parezca un botón (sin bordes redondeados, como aviso). El botón «Programar» grande está bien. *Hecho.*
6. **Pantalla «Ya has votado»**: no ofrece ninguna salida; añadir al menos una (por ejemplo, ver/comprobar el recibo o volver al inicio).
7. **Comprobante en PDF** para el votante: código del recibo, **QR** que lleve al enlace de comprobación y logo de VeriVoto, adjunto al correo.
   *Hecho como descarga en la pantalla «Voto registrado» (D-71). No puede ir adjunto al correo: el servicio que conoce el correo no conoce el recibo, y juntarlos rompería el secreto del voto. Ojo: en la demo se dijo que el recibo llegaba por correo; no es así, solo se muestra en pantalla. Conviene aclarárselo a Javi.*
8. **Informe en PDF del resultado** al cerrar la votación, enviado también a los votantes. Se quieren las dos cosas (comprobante y resultado).
   *Hecho en parte: el votante (con su enlace) y el enlace público descargan el acta en PDF (D-71). Falta decidir si se envía un correo «ya está el resultado» con el enlace.*
9. Limpiar los textos de ejemplo del calendario/formulario («todo eso lo tienes que limpiar»).

## 3. Pruebas y despliegue

- Prueba e2e de la interfaz con una herramienta de automatización (Selenium, Cypress o Playwright), con script, y
  **documentada paso a paso en la memoria**. *Script hecho el 04/12 con Playwright (`scripts/evaluation/e2e-flujo-completo.mjs`, 15 pasos en `docs/evaluation/e2e-flujo-completo.md`); primera ejecución el domingo 06/12.*
- **Despliegue de prueba accesible desde fuera** con **ngrok** (dominio fijo) y correo real por **Gmail** (contraseña de aplicación); `scripts/dev/remote-demo.ps1` para hacer una
  prueba real con Javi (que le llegue el correo y vote) y para la defensa. Enviarle el enlace, abierto hasta el 07/01.
- Repositorio: Javi no lo haría público hasta terminar. **El autor lo pasa a privado.**

## 4. Defensa

- **Presencial obligatoria** (acuerdo de la comisión desde hace un mes; solo excepciones críticas, decididas por los cinco miembros).
- **Demo en vivo**: los tres miembros del tribunal (y Javi) votan. Usuarios preparados (Tribunal 1, 2, 3).
- **Vídeo de respaldo** por si falla: votación rápida, que voten al menos un par de personas y que se vea cómo llega el resultado final.
- Sin plantilla obligatoria. Estructura: introducción y motivación, objetivos, planificación (y desvíos), repaso de RF y RNF, implementación con algún ejemplo, **validación y pruebas** (lo más importante), demo en vivo, conclusiones y trabajo futuro, y palabra al tribunal.
- Duración: hueco de 1 h; presentación de **25 a 30 minutos** (menos de 20 es raro), luego 10–15 de preguntas.
- Enviarle las diapositivas antes; **ensayo online** después de depositar la memoria.

## 5. Trámites

- Título: preguntar al **Servicio de Títulos** si se puede pedir online sin volver a Almería. Pedir al secretario del
  tribunal que suba y firme el acta el mismo día de la defensa (tiene 48 h) y preguntar a Títulos cuánto tiempo pasa
  desde la firma hasta poder expedir el título.
