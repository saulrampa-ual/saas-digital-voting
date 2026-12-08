# Guion de la reunión con Javi · viernes 04/12/2026, 12:00 (videoconferencia)

Este documento es el guion completo: **qué vas a decir** (las frases en cursiva y entre comillas son para decirlas
tal cual o con tus palabras), **qué enseñas en pantalla** y **los pasos exactos** para enseñarlo. Está ordenado
como irá la reunión. Duración prevista: 45–60 minutos.

Leyenda:

- 🗣️ **Di:** lo que dices.
- 🖥️ **Enseña:** lo que compartes en pantalla, con los pasos.
- ❓ **Si te pregunta:** preguntas probables y tu respuesta.
- ✍️ **Apunta:** qué anotar de su respuesta en `docs/tutor/preguntas-reunion.md`.

---

## PARTE A · Preparación

### Jueves por la tarde (1 hora)

1. **Compila la memoria** (en la carpeta `Plantilla-TFM-Informatica-UAL`, como siempre) y comprueba en el PDF:
   - capítulo «Pruebas y evaluación» → sección «Evidencia por requisito no funcional» → la tabla «Evidencia disponible
     por requisito no funcional» (la tabla 13.2): RNF-7, 12, 13 y 15 dicen «Aceptado»;
   - la frase de debajo: «de los diez requisitos Must, siete están aceptados…»;
   - la tabla 7.1 de prioridades (capítulo de requisitos no funcionales).
   Anota el **número de página** de cada una en la tabla del final de esta guía (apartado C), para ir directo.
   Paginas donde estan
   Tabla 7.1: página 50.
   Tabla 13.2: páginas 74–76 — RNF-7 en la 74, RNF-12 en la 75 y RNF-13/RNF-15 en la 76.
   Frase de los siete Must aceptados: página 77.
   
   
2. **Prepara el anexo** que le mandaste (casos de uso RF-01 y RF-09 en tabla y los dos diagramas): ábrelo y déjalo
   en una pestaña.
   
   PAginas donde estan:
   Caso de uso RF-01: páginas 26–27.
   Caso de uso RF-09: página 34.
   Diagrama de gestión: página 53.
   Diagrama de votación: página 54.
   
3. **Ensaya en voz alta** las partes 1 (novedades), 5 (H1c) y 9 (fallos corregidos). Son las que más vas a explicar.
   Con una vez basta.

### Viernes a las 11:30 (20 minutos)

1. Arranca todo (por si pide la demo):
   ```powershell
   docker compose -f infra/compose.yaml --env-file infra/.env up -d
   .\scripts\dev\start-services.ps1
   ```
   En otra ventana: `cd frontend` y `npm start`.
2. Comprueba que abren <http://localhost:4200/admin> (consola) y <http://localhost:8025> (Mailpit).
3. Abre `.local/demo-ual.md` y busca en «Elección en curso: Representantes en Junta de Centro» un votante con
   **«no»** en la columna «Ya votó». Ese es el que usarás si pide ver cómo se vota. **No compartas ese fichero en
   pantalla** (tiene los enlaces personales).
4. Deja abiertas estas ventanas, en este orden:
   1. el **PDF** de la memoria;
   2. el **anexo** (casos de uso y diagramas);
   3. el **navegador** con la consola en una pestaña y Mailpit en otra;
   4. `docs/tutor/preguntas-reunion.md`, **solo para ti**, para apuntar.
5. En la videoconferencia, **comparte una sola ventana** (la que toque), nunca el escritorio entero.

---

## PARTE B · La reunión, paso a paso

### 0. Saludo y orden del día (1 minuto)

🗣️ **Di:**
> *«Hola, Javi. Gracias por buscar el hueco. Te propongo este orden: primero te cuento en tres minutos lo que he
> avanzado desde el correo; después las preguntas que te mandé, empezando por las que bloquean la memoria; luego tres
> preguntas nuevas, y al final el calendario. Si te parece, voy apuntando tus respuestas.»*

---

### 1. Novedades desde el último correo (3 minutos)

🖥️ **Enseña:** el PDF.
1. Ve al capítulo «Pruebas y evaluación» → sección «Evidencia por requisito no funcional».
2. Para en la tabla «Evidencia disponible por requisito no funcional».
3. Señala con el ratón la columna «Estado» de arriba abajo mientras hablas.
PAginas donde estan:
- Capítulo 13, sección «Evidencia por requisito no funcional»: página impresa 73.
- Tabla «Evidencia disponible por requisito no funcional»: páginas impresas 74–76. La columna «Estado» continúa por esas tres páginas.
En el visor del PDF corresponden a las páginas físicas 85–88: sección en la 85 y tabla en las 86–88.


🗣️ **Di:**
> *«Desde el correo del 30 he evaluado de extremo a extremo los requisitos imprescindibles de seguridad, con todo el
> sistema funcionando en local: gateway, Keycloak, las bases de datos reales y los cinco servicios. Hoy tengo siete de
> los diez Must aceptados: accesibilidad, uso del votante y comprensión del recibo, que ya conocías, y cuatro nuevos:
> prevención de errores al votar, unicidad del voto, integridad y trazabilidad, y aislamiento entre organizaciones.»*
>
> *«En cada prueba sigo el mismo método: escribo el criterio antes de medir y no lo cambio después; el script
> comprueba que la versión que responde es la del commit que anoto, y si una ejecución no vale, la repito y la
> informo igualmente. Es lo que aprendí de la prueba de carga.»*
>
> *«Lo más importante: las pruebas de integridad encontraron dos fallos reales, que ya están corregidos y probados de
> nuevo. Te los enseño en la pregunta 8. Quedan tres Must: el secreto del voto, la seguridad de acceso y la protección
> de datos.»*

🗣️ **Si quiere un ejemplo concreto ahora, di:**
> *«Por ejemplo, para la unicidad lancé veinte votos a la vez con el mismo token, cinco veces: en las cinco entró un
> solo voto y los otros diecinueve se rechazaron; en la urna quedaron exactamente diez votos para diez votantes.»*

---

### 2. Pregunta 1 · Casos de uso en tabla (3 minutos)

🖥️ **Enseña:** el anexo → la tabla del caso de uso **RF-09 «Emitir voto»**.
1. Recorre con el ratón: identificador, actor, precondición, flujo principal, excepciones y requisitos relacionados.
PAginas donde estan:
página impresa 34 (página 46 del visor PDF).

🗣️ **Di:**
> *«Me pediste los casos de uso en tabla. He convertido dos como ejemplo, RF-01 y RF-09. En RF-09 el flujo va desde
> "el votante abre su enlace" hasta "recibe el recibo", con los pasos numerados; debajo, las excepciones, como el
> código incorrecto o la votación cerrada, y los requisitos relacionados. Los demás los convierto con un script en
> cuanto me digas que el formato te vale. ¿Lo aplico así a todos, o quieres añadir o quitar alguna fila?»*

❓ **Si te pregunta:**
- *«¿Por qué solo dos?»* → *«Para no convertirlos todos dos veces si cambiabas el formato.»*
- *«¿Cuánto tardas?»* → *«Con el script, una tarde, más revisarlos.»*

✍️ **Apunta:** formato aprobado sí/no y las filas que añade o quita.

---

### 3. Pregunta 2 · Diagramas de casos de uso (2 minutos)

🖥️ **Enseña:** el anexo → primero el diagrama de **gestión**, después el de **votación**.
1. En el de gestión, señala el actor «Persona de gestión» y las flechas de herencia hacia los cuatro perfiles.
PAginas donde estan:
- Gestión: página impresa 53 (página 65 del visor PDF).
- Votación: página impresa 54 (página 66 del visor PDF).
El actor «Persona de gestión» y las flechas de herencia están en el diagrama de gestión, página 53.


🗣️ **Di:**
> *«Como me pediste en octubre, hay un actor general, "Persona de gestión", con lo común (iniciar sesión, consultar
> procesos), y de él heredan el superadministrador, el administrador, el gestor de censo y el auditor, cada uno con
> sus casos. El de votación solo tiene al votante: acceder, votar, comprobar el recibo y ver el resultado. Mi
> propuesta es que estos dos sustituyan a la figura que hay ahora en la memoria, porque se leen mejor en una página.
> ¿Te parece?»*

❓ **Si te pregunta:** *«¿Dónde están el proveedor de identidad y el de correo?»* → *«Como actores secundarios: el de
identidad en el inicio de sesión y el de correo en el envío del código.»*

✍️ **Apunta:** sustituyen / se añaden / se queda la actual.

---

### 4. Pregunta 3 · Prioridades de los RNF (4 minutos)

🖥️ **Enseña:** el PDF → la tabla 7.1 (prioridades con asterisco). Después vuelve a la tabla 13.2.
PAginas donde estan:
Tabla 7.1 — prioridades con asterisco: página impresa 50 (página 62 del visor).
Tabla 13.2 — evidencia por RNF: páginas impresas 74–76 (páginas 86–88 del visor).

🗣️ **Di:**
> *«La especificación no daba prioridad a los requisitos no funcionales, así que propuse una con MoSCoW, marcada con
> asterisco hasta que la confirmes. Must: accesibilidad, uso del votante, comprensión de la verificación, prevención
> de errores, y del 11 al 16 todo lo de seguridad y secreto del voto. Should: el resto, incluido el rendimiento.
> Could: la instalación como aplicación (PWA).»*
>
> *«Te lo pregunto porque cambia cómo se lee la evaluación: si el rendimiento pasara a Must, la prueba de carga
> rechazada sería un requisito imprescindible no cumplido, y eso lo tendría que decir en las conclusiones y en la
> defensa. ¿Confirmas estas prioridades?»*

❓ **Si te pregunta:**
- *«¿Por qué el rendimiento no es Must?»* → *«Porque el uso previsto son votaciones internas pequeñas; quinientas
  personas a la vez es un objetivo de escala, no algo que impida votar. Si lo prefieres Must, lo cambio y lo explico.»*
- *«¿Quién decidió las prioridades?»* → *«Las propuse yo; por eso tienen asterisco.»*

✍️ **Apunta:** confirmadas / cambios (sobre todo RNF-17).

---

### 5. Pregunta 4 · Prueba de carga (H1c) (5 minutos)

🖥️ **Enseña:** el PDF → capítulo «Pruebas y evaluación» → sección «Hipótesis y resultados» → los párrafos de H1c y
H1c serie B y C.
PAginas donde estan:
los párrafos de H1c, H1c serie B y H1c serie C están en la página impresa 72 (página 84 del visor PDF).
La sección «Hipótesis y resultados» comienza en la página impresa 70; la fila H1c de la tabla 13.1 está en la 71

🗣️ **Di:**
> *«H1c pide que, con 500 personas votando a la vez, el 95 % de los votos se registre en menos de dos segundos. Lo
> medí en tres versiones: la inicial, una con las colas de conexión ampliadas y otra que confirma los votos por grupos.
> En las tres se rechaza: el 95 % tardó entre 2,4 y 7,2 segundos. Pero en las tres la cadena quedó íntegra y no hubo
> ningún voto duplicado: el sistema es correcto, no rápido con esa carga en un portátil.»*
>
> *«Mi propuesta es dejarla rechazada y tratarla como limitación y trabajo futuro, porque el anteproyecto pide medir y
> documentar también lo que no se alcanza. La alternativa es añadir una medición complementaria con 50, 100 y 200
> usuarios, sin cambiar el criterio. ¿Cuál prefieres?»*

❓ **Si te pregunta:**
- *«¿Por qué no bajas a 200 usuarios?»* → *«Porque los 500 se fijaron antes de medir. Bajarlos después de ver el
  resultado sería mover el criterio para aprobar. Solo tú, como cliente, podrías cambiar el requisito, y aun así la
  medición con 500 seguiría rechazada.»*
- *«¿Dónde está el cuello de botella?»* → *«Repartido entre el gateway, la urna y el servicio de acceso; medir cada
  tramo por separado lo dejo como trabajo futuro.»*
- *«¿Cuántos aguanta?»* → *«Unos 55 votos por segundo; en dos segundos, del orden de cien. Es una estimación: solo la
  medición complementaria lo diría con datos.»*
- *«¿Mantienes la confirmación por grupos?»* → *«Sí: no mejoró la carga, pero corrige un caso en el que un fallo de
  red podía dejar votar dos veces.»*

✍️ **Apunta:** opción A (rechazada) o B (complementaria) y si mantiene IMP-64.

---

### 6. Pregunta 5 · Accesibilidad con el Narrador (3 minutos)

🖥️ **Enseña:** el PDF → la tabla de hipótesis (fila H1a) y el párrafo de H1a debajo.
PAginas donde estan:
Fila H1a de la tabla de hipótesis: página impresa 70 (página 82 del visor).
Párrafo de H1a que aparece debajo: páginas impresas 71–72 (páginas 83–84 del visor).

🗣️ **Di:**
> *«El criterio que validaste tiene dos partes. La automática, con axe, se cumple: cero incumplimientos críticos o
> serios. La manual con lector de pantalla la hice el 22 de noviembre con el Narrador de Windows, porque NVDA no leía
> la página en mi equipo: 39 de 39 comprobaciones obligatorias, cero bloqueos y dos incidencias menores que ya están
> corregidas.»*
>
> *«Además encontré que los botones verdes bajaban a un contraste de 3,3 a 1 al recibir el foco, por debajo del
> mínimo de 4,5. El guion preveía corregir y volver a medir antes de decidir, y así lo hice: ahora están en 5,26 a 1.
> ¿Te parece válido el Narrador en lugar de NVDA, y corregir el contraste antes de decidir?»*

❓ **Si te pregunta:**
- *«¿Lo probó alguien que use lector de pantalla a diario?»* → *«No, lo hice yo. Está escrito como limitación.»*
- *«¿Y si no me vale?»* → *«Si no te vale el Narrador, H1a queda sin decidir hasta repetirla con NVDA en otro equipo.
  Si no te vale la corrección previa, queda rechazada en la versión inicial y aceptada en la corregida.»*

✍️ **Apunta:** Narrador sí/no; corrección previa sí/no.

---

### 7. Pregunta 6 · Inicio de sesión institucional (2 minutos)

🖥️ **Enseña:** nada (solo hablar).

🗣️ **Di:**
> *«El inicio de sesión con cuenta institucional está programado, pero no puedo probarlo: haría falta cuentas
> @inlumine.ual.es y la configuración del proveedor de identidad de la UAL, que no tengo. Por eso la opción está
> oculta en la consola y la dejo como limitación y trabajo futuro. ¿Estás de acuerdo, o sabes si la universidad
> facilita un entorno de prueba para TFM?»*

❓ **Si te pregunta:** *«¿Qué haría falta exactamente?»* → *«Que el servicio de identidad de la UAL dé de alta la
aplicación y unas cuentas de prueba; lo demás es configuración de Keycloak.»*

✍️ **Apunta:** trabajo futuro sí/no; si hay entorno de prueba, a quién pedirlo.

---

### 8. Pregunta 7 · Alcance final (2 minutos)

🖥️ **Enseña:** el PDF → la tabla 4.3 (priorización de requisitos funcionales), fila RF-11.
PAginas donde estan:
La fila RF-11 de la tabla 4.3 está en la página impresa 18 , que corresponde a la página 30 en el visor PDF.


🗣️ **Di:**
> *«Para cerrar el alcance: quedan fuera el cambio de voto, que ya acordamos, los requisitos 22 y 23, los webhooks y
> los SMS, y el despliegue público; todo se ejecuta y se evalúa en local con datos ficticios. Los cinco objetivos del
> anteproyecto están cubiertos. ¿Lo damos por cerrado?»*

✍️ **Apunta:** alcance cerrado sí/no; algo que añadir.

---

### 9. Pregunta 8 (nueva) · Los dos fallos encontrados y los límites (6 minutos)

🖥️ **Enseña:** el PDF → tabla 13.2 → fila **RNF-13**. Si quiere más detalle, abre en el navegador o en el editor
`docs/evaluation/integridad-rnf13-cadena.md` y baja hasta la tabla de casos C0–C13.
PAginas donde estan:
La fila RNF-13 de la tabla 13.2 está en la página impresa 76, página 88 en el visor PDF.

🗣️ **Di (el método):**
> *«Para la integridad no me quedé en las pruebas unitarias: altero la base de datos real como lo haría un atacante con
> acceso, y compruebo que la verificación del auditor lo detecta y que el escrutinio se bloquea. Probé doce
> alteraciones: cambiar una huella, borrar o reordenar eventos, añadir o borrar votos, cambiar la posición de las
> opciones…»*

🗣️ **Di (fallo 1):**
> *«Diez se detectaban, pero dos no: si cambiaba en la base los textos de las opciones, por ejemplo intercambiando
> "Lista Azul" y "Lista Verde", la verificación seguía diciendo que todo estaba íntegro y el resultado salía con los
> nombres cambiados. La huella de la papeleta solo guardaba la estructura, no los textos. Lo corregí: ahora la huella
> incluye la pregunta, las opciones y el título, y ese cambio rompe la cadena y bloquea el escrutinio. Repetí la prueba
> y se detectan las doce.»*

🗣️ **Di (fallo 2):**
> *«El segundo estaba en el registro de acciones administrativas: el usuario de la base de datos que usa la aplicación
> era el propietario de la tabla, así que podía desactivar la protección y editarla. Ahora la aplicación se conecta con
> otro usuario que solo puede añadir y leer. Repetida la prueba, ya no puede.»*

🗣️ **Di (los límites):**
> *«Hay tres cosas que no se detectan, y las dejé escritas antes de medir. Una: si alguien cambia la opción de un voto
> antes del escrutinio, porque la cadena no guarda las opciones; si las guardara, el orden de los votos junto con su
> opción permitiría saber qué votó cada uno. Después del escrutinio sí se detecta. Dos: quien pueda escribir en la base
> podría rehacer toda la cadena antes de que se publique la huella final. Tres: un superusuario de PostgreSQL puede
> editar el registro de acciones.»*
>
> *«Mi pregunta: ¿te parece bien presentarlo en la memoria así, con el resultado antes y después de cada corrección,
> como hice con la prueba de carga? ¿Y aceptas esos tres límites?»*

❓ **Si te pregunta:**
- *«¿Por qué no lo vieron antes las pruebas unitarias?»* → *«Porque probaban lo que el diseño decía detectar. La
  prueba nueva ataca la base real, y eso destapó lo que faltaba.»*
- *«¿Y los procesos antiguos?»* → *«Siguen con la huella anterior a partir de una fecha de corte. La hora de apertura
  va dentro de la huella, así que nadie puede hacer pasar un proceso nuevo por uno antiguo.»*
- *«¿El primer límite no es grave?»* → *«Es el compromiso entre integridad y secreto del voto, decidido desde el
  diseño. Y la base de la urna está separada de todo lo demás; quien llega a escribir en ella ya ha roto otra
  barrera.»*

✍️ **Apunta:** presentación antes/después sí/no; límites aceptados sí/no.

---

### 10. Pregunta 9 (nueva) · HTTPS (2 minutos)

🖥️ **Enseña:** nada.

🗣️ **Di:**
> *«El requisito de seguridad de acceso pide HTTPS, pero el TFM solo funciona en local. Tengo dos opciones: activar
> HTTPS en local con un certificado propio y probar que por HTTP no se sirve ningún dato, que me lleva unas cuatro
> horas; o dejarlo ligado a un futuro despliegue y contarlo como limitación, con ese requisito en evidencia parcial.
> El resto (contraseñas con hash, bloqueo tras cinco intentos, segundo factor y caducidad de la sesión) ya está
> configurado y lo voy a medir igual que los demás. ¿Qué prefieres?»*

✍️ **Apunta:** A (HTTPS local) o B (limitación).

---

### 11. Pregunta 10 (nueva) · Lo que queda y el calendario (5 minutos)

🗣️ **Di:**
> *«Me quedan tres Must: el secreto del voto, con una prueba de que no se puede relacionar a una persona con su voto;
> la seguridad de acceso, y la protección de datos, con un inventario de los datos personales y el borrado de extremo a
> extremo. Calculo terminarlos la semana que viene. Después, la revisión editorial de la memoria y la defensa.»*
>
> *«El calendario que tengo es entrega al director el 18 de enero y entrega oficial el 27. Te propongo mandarte el PDF
> completo a mediados de diciembre y otra versión antes del 18. ¿Te viene bien, o quieres verlo antes? ¿Hay algo de
> lo que queda que prefieras recortar o priorizar?»*

🗣️ **Y para la defensa, pregunta:**
> *«Sobre la defensa: ¿hay plantilla oficial para las diapositivas? ¿Prefieres demo en vivo o un vídeo corto? Yo
> propongo un vídeo de uno o dos minutos para no depender del entorno. ¿Se sabe ya la fecha o el tribunal? ¿Te
> gustaría ver un ensayo a mediados de enero?»*

✍️ **Apunta:** fechas, qué se entrega además del PDF, próxima revisión, defensa.

---

### 12. Demo (solo si te la pide, 5–8 minutos)

🗣️ **Di antes de empezar:**
> *«Te lo enseño con los datos ficticios de la demo de la UAL, en local.»*

**A. Votar (comparte solo el navegador):**
1. Pestaña de **Mailpit** (<http://localhost:8025>) → busca la invitación del votante que elegiste (el de «no» en
   «Ya votó») → ábrela y pulsa su enlace. *(No enseñes `.local/demo-ual.md`.)*
2. Pantalla de bienvenida → **Empezar**. 🗣️ *«Pide un código de seis cifras al correo de la persona.»*
3. Vuelve a Mailpit → copia el código → escríbelo.
4. Papeleta → pulsa **Revisar mi voto** sin elegir. 🗣️ *«Si no eliges, te avisa en la misma pantalla.»*
5. Elige una opción → **Revisar mi voto** → 🗣️ *«Siempre hay un resumen antes de votar.»* → **Cambiar mi selección** →
   elige otra → **Revisar mi voto** → **Confirmar y votar**.
6. Pantalla «Voto registrado» → 🗣️ *«El recibo demuestra que el voto está en la urna, no qué se votó.»* →
   **Comprobar mi recibo**.
7. Vuelve a abrir el mismo enlace → 🗣️ *«Si vuelve a entrar, le dice que ya ha votado.»*

**B. Consola (solo si queda tiempo):**
1. <http://localhost:4200/admin> → entra como `admin@ual.test` (contraseña de la demo + código de Mailpit).
2. **Procesos** → «Elección en curso» → **Participación**: 🗣️ *«La participación se cuenta por día, sin horas, para que
   no se pueda cruzar con el orden de la urna.»*
3. **Resultados** de la «Elección pasada»: 🗣️ *«El navegador recalcula la huella del resultado con los votos
   publicados; si alguien los cambiara, no coincidiría.»*

---

### 13. Cierre (2 minutos)

🗣️ **Di:**
> *«Repaso lo que me llevo: [lee tus notas: 1 formato…, 2 diagramas…, 3 prioridades…, 4 carga…, 5 accesibilidad…,
> 6 SSO…, 7 alcance…, 8 fallos y límites…, 9 HTTPS…, 10 calendario…]. Esta semana lo aplico en la memoria y te
> escribo con los cambios. ¿Quedamos en que te mando el PDF completo el [fecha]? Gracias, Javi.»*

---

## PARTE C · Chuleta (tenla a mano durante la reunión)

**Páginas del PDF** (rellénalas el jueves):

| Qué | Página |
| --- | --- |
| Tabla 7.1 · prioridades de los RNF | |
| Tabla 4.3 · priorización de los RF (RF-11) | |
| Tabla de hipótesis (H1a, H1b, H1c, RNF-4) | |
| Párrafos de H1c, series B y C | |
| Tabla 13.2 · evidencia por RNF | |
| Frase «de los diez requisitos Must, siete…» | |

**Cifras:**

| Tema | Cifra |
| --- | --- |
| Must aceptados | 7 de 10 (RNF-1, 3, 6, 7, 12, 13, 15). Faltan RNF-11, 14, 16 |
| Votantes (H1b) | 5 de 5 en ≤ 3 min (mediana 51 s, máx. 79 s); 5 de 5 entienden el recibo |
| Administradores (RNF-4) | 5 de 5 sin formación; máx. 4 min (límite 10) |
| Accesibilidad (H1a) | 39 de 39 comprobaciones, 0 bloqueos; contraste 3,32 → 5,26:1 |
| Carga (H1c) | Rechazada en 3 versiones: p95 2,4–7,2 s con 500; ~55 votos/s; cadena íntegra |
| Unicidad (RNF-12) | 5 × 20 envíos simultáneos → 1 voto por votante |
| Errores al votar (RNF-7) | 4 papeletas × 2 tamaños; selecciones no válidas → 400 sin gastar el token |
| Integridad (RNF-13) | 12 alteraciones detectadas (antes 10); 23 tipos de acción registrados y no editables |
| Aislamiento (RNF-15) | 38 de 38 accesos de otra organización rechazados, sin datos |
| Pruebas | Backend 183, frontend 263, todo en verde |
| Fechas | Director 18/01/2027 · oficial 27/01/2027 · código congelado 15/01 |

**Frases para cuando te bloquees:**

- *«Eso lo fijé antes de medir y no lo cambié a la vista del resultado.»*
- *«Lo dejo escrito como limitación y como trabajo futuro, con la cifra medida.»*
- *«La decisión es tuya como cliente; mi propuesta es esta, por este motivo.»*
- *«No lo tengo aquí; lo compruebo y te lo mando por correo hoy.»*

**Después de la reunión:** apunta cada respuesta en la columna «Respuesta» de la tabla de
`docs/tutor/preguntas-reunion.md` y pásamelas; las llevo a `docs/ai/PLAN.md` y `docs/ai/DECISIONS.md` y aplico los
cambios en la memoria.
