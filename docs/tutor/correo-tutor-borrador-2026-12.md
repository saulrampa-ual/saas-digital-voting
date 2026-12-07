# Borrador de correo a Javi (enviar antes del 14/12)

Resultados rellenados el 07/12/2026 con los ficheros de `docs/evaluation/resultados-*`. Falta lo que está entre
[corchetes]: el enlace de prueba y la franja horaria (salen del plan del lunes: Gmail y modo remoto) y la fecha de la
memoria.

---

**Asunto:** TFM VeriVoto · cambios tras la reunión del 04/12 y enlace para probarlo

Hola, Javi:

Gracias otra vez por la reunión del viernes. Te resumo lo que he hecho con tus indicaciones:

1. **Casos de uso y requisitos de información:** todos en tabla, con el formato que aprobaste.
2. **Diagramas de casos de uso:** rehechos en UML, con un actor por perfil (superadministrador, administrador,
   gestor de censo y auditor, este último separado del administrador) y solo lo común en el actor general.
3. **Consola:** los enlaces de «Primeros pasos» a la misma altura, el texto del resultado público aclarado, las
   etiquetas de estado alineadas, la nota de apertura y cierre separada del botón y una salida en «Ya has votado».
4. **Censo como lista:** en el paso «Censo» se puede escribir una lista de correos y nombres sin salir del asistente.
5. **Enlace para WhatsApp:** cada votación tiene un enlace general que se puede compartir; cada persona escribe su
   correo y, solo si está en el censo, le llega ahí su enlace personal.
6. **PDF:** comprobante del voto con un QR que abre la comprobación, y acta descargable por el votante. Una
   aclaración sobre lo que dije en la reunión: el recibo **no** se envía por correo, solo se muestra al votar y ahora
   se puede descargar en PDF. No puede ir por correo porque el servicio que conoce el correo no conoce el recibo, y
   juntarlos permitiría relacionar a la persona con su voto.
7. **Aviso al publicar el resultado:** tras el escrutinio, cada votante recibe un correo con su enlace para verlo.
8. **Prueba automática de la interfaz** con Playwright (15 pasos, de crear la votación a ver el resultado, con la
   consola y un móvil simulado): pasa los 15 pasos en la versión final. Además encontró un fallo real: el enlace del QR
   del comprobante no comprobaba el recibo solo; ya está corregido y tiene su prueba.
9. **Requisitos de seguridad que faltaban**, con el criterio escrito antes de medir:
   - **Secreto del voto:** la primera ejecución válida **falló**. Juntando la base de la urna y la de acceso, el
     script emparejaba a los 20 votantes con su voto, porque la urna guardaba los votos en orden de llegada y el
     servicio de acceso guardaba ese mismo orden. Lo corregí sin tocar el criterio: al escrutar, la urna reordena sus
     votos al azar, y al publicar el resultado se borran los tokens y las horas de los códigos. Repetida la prueba,
     acierta 12 de 20, lo mismo que el azar (p = 0,48). Queda como límite quien copie las dos bases antes del
     escrutinio.
   - **Datos personales:** se cumple. La primera vez falló porque el inventario no incluía una tabla; la añadí y la
     repetí entera.
   - **Acceso seguro:** se cumple todo lo comprobable en local (contraseñas con argon2, bloqueo tras cinco fallos
     comprobado en vivo, código por correo obligatorio, sesión de 5 minutos). HTTPS queda como limitación porque el
     sistema solo se ejecuta en local.

   Con esto, 9 de los 10 requisitos imprescindibles quedan aceptados y RNF-14 con evidencia parcial por HTTPS. Las
   pruebas han encontrado tres fallos reales en total (textos de la papeleta, registro de acciones y secreto del voto),
   y los tres están corregidos y vueltos a probar.
10. **Defensa:** presentación ajustada a 25–30 minutos con demo en vivo y vídeo de respaldo. Te mando las diapositivas
    [cuando estén / adjuntas].

**Para que lo pruebes:** [enlace general del proceso de prueba]. Escribe tu correo en esa página y te llegará tu enlace
personal para votar (la primera vez ngrok muestra un aviso; basta con pulsar «Visit Site»). Funciona mientras tengo
el portátil encendido con el sistema arrancado: [franja horaria].

Te mando el PDF completo de la memoria [fecha, en la semana del 14 al 18/12]. Si el día 14 o 15 no te ha llegado
nada mío, te escribo para recordártelo.

Un saludo,
Saúl
