# H1c · Intento de mejora y traza del rendimiento (preparado el 08/12/2026)

Indicación del tutor (reunión del 04/12/2026): intentar mejorar el rendimiento de la emisión con 500 votantes a la vez y
**documentar la traza**, es decir, medir dónde se va el tiempo en cada tramo del camino de un voto.

## 0. Qué no cambia

- **H1c sigue rechazada.** Las series A, B y C se cerraron con reglas fijadas antes de medir (`docs/evaluation/carga.md`,
  regla 6 de la serie C: «No habrá más series después»). Lo que se mida aquí es una **medición exploratoria de mejora**
  (serie M) y se informa aparte, sin reabrir la decisión ni cambiar el criterio (p95 < 2 s, 475 de 500 respuestas en
  menos de 2 s).
- Mismo equipo, mismo script (`tests/load/voting.js`), 500 VU a la vez y sin rampa, para que se pueda comparar con A–C.
- **Secreto del voto (RNF-11).** La traza se toma con **métricas agregadas** (histogramas por tramo) y nunca con un log
  por voto: un log con la hora de cada voto en ballot-box y otro en voter-access permitiría emparejarlos por tiempo.

## 1. El camino de un voto (leído en el código)

```
k6 ──► api-gateway :8000 ──► ballot-box :8084  POST /processes/{id}/votes
                               1. lee la papeleta (BD pg-ballot)
                               2. HTTP a voter-access :8083  /internal/v1/voting-tokens/consume
                                     · valida el JWT de servicio
                                     · transacción en pg-main: token FOR UPDATE, instantánea, participación FOR UPDATE,
                                       2 UPDATE
                               3. GroupCommitVoteWriter: guarda el voto y el evento encadenado (pg-ballot, por grupos)
```

## 2. Hipótesis ordenadas (de lo leído, sin medir todavía)

| N.º | Hipótesis | Por qué se sospecha | Cómo se ve en la traza |
| --- | --- | --- | --- |
| T1 | **Pool de conexiones a la BD de 10** (valor por defecto de Hikari) en ballot-box y voter-access, frente a 200 hilos de Tomcat | Ningún `application.yml` fija `maximum-pool-size`; con 200 peticiones a la vez, 190 esperan conexión | `hikaricp.connections.pending` alto y `hikaricp.connections.acquire` del orden de segundos |
| T2 | **Cliente HTTP interno sin reutilización de conexiones** (`SimpleClientHttpRequestFactory`, basado en `HttpURLConnection`) | Bajo concurrencia abre una conexión TCP nueva por voto hacia voter-access; en Windows eso cuesta y llena puertos efímeros | Tiempo del tramo 2 visto desde ballot-box mucho mayor que el tiempo de servidor de voter-access |
| T3 | **CPU de `pg-main` al 94 %** (serie C) | `pg-main` aloja voter_access_db, election_db, identity_db y Keycloak; el consumo del token son 5 sentencias con dos bloqueos | `docker stats` y tiempo de servidor de `/consume` |
| T4 | **Todo en un portátil** | k6, cinco JVM, Docker y el navegador compiten por la CPU; en A–C no se midió la CPU de los procesos Java | `Get-Counter '\Process(java*)\% Processor Time'` durante la ejecución |
| T5 | **Cola del sistema en el *gateway*** | Las conexiones rechazadas (`0`) de A–C ocurren en `127.0.0.1:8000` | Número de `0` en k6 con todo lo demás igual |

## 3. Pasos (uno cada vez, para saber qué ayuda)

Cada paso: humo con 20 VU (no cuenta) y **una** ejecución de 500 VU, que se informa siempre. Se anota commit, cambios de
configuración, resultados de k6 y la traza.

| Paso | Cambio | Tipo | Necesita aprobación |
| --- | --- | --- | --- |
| M0 | Línea base con la versión actual (`e4c237d` o posterior) **y la traza** | Medición | IMP-97 (exponer métricas en local) |
| M1 | Pool de BD a 40 en ballot-box y voter-access (`SPRING_DATASOURCE_HIKARI_MAXIMUMPOOLSIZE=40`, solo variable de entorno). Antes, comprobar `max_connections` de `pg-main` (por defecto 100: Keycloak, identity, election y voter-access comparten instancia) | Configuración | Sí (sin código) |
| M2 | Hilos virtuales en ballot-box y voter-access (`SPRING_THREADS_VIRTUAL_ENABLED=true`, solo variable de entorno) | Configuración | Sí (sin código) |
| M3 | Cliente HTTP interno con conexiones reutilizadas (`JdkClientHttpRequestFactory` con un `HttpClient` compartido) en ballot-box | Código pequeño | IMP-98 |
| M4 | Lo que la traza de M0–M3 señale como siguiente tramo | Se decide con datos | — |

Si un cambio no mejora, se deshace antes del siguiente. Los cambios que mejoren y se queden en el código pasan por el
flujo normal: pruebas, E2E y RNF-11 (`RNF11_RUN` siguiente), porque tocan la urna y voter-access.

## 4. Qué se registra en cada ejecución

- k6: `201`, `0` (rechazadas), p50, p90, p95, p99, máx., p95 de los `201`, respuestas en menos de 2 s.
- Traza (de `/actuator/metrics`, antes y después de la ejecución; la diferencia es la de la ejecución):
  - ballot-box: `http.server.requests` de `/votes` (tiempo total), `verivoto.vote.consume` (tramo 2, propuesto en
    IMP-97), `verivoto.vote.write` (tramo 3), `hikaricp.connections.acquire` y `.pending`.
  - voter-access: `http.server.requests` de `/internal/v1/voting-tokens/consume` y `hikaricp.connections.acquire`.
  - api-gateway: `spring.cloud.gateway.requests` (si se expone) o solo k6.
- CPU: `docker stats --no-stream` cada 2 s y el contador de CPU de los procesos `java` del punto T4.
- Integridad tras cada ejecución, como en A–C: cadena íntegra, eventos de voto = `201` = personas marcadas.

## 5. Cómo se presenta en la memoria

Un apartado «Intento de mejora tras el rechazo» dentro de H1c: la decisión no cambia; se muestra la traza (qué tramo
consume el tiempo), qué cambio se probó, cuánto mejoró cada uno y qué quedaría para un despliegue real (instancias
separadas de PostgreSQL, varias réplicas de ballot-box, pruebas desde otra máquina).
