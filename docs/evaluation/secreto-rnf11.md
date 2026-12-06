# RNF-11 · Secreto del voto: prueba de no correlación

Protocolo y criterio **fijados el 04/12/2026, antes de medir** (plan: `plan-must-parciales.md`, sección 3).

## 1. Modelo de atacante (por escrito)

- **A**: lee la base de ballot-box (`ballot_box_db`) completa.
- **B**: lee la base de voter-access (`voter_access_db`) completa.
- **C**: lee los logs de los cinco servicios (`.local/logs`).
- **A + B**: las dos bases a la vez, en reposo.

Fuera de alcance, ya declarado en la memoria: quien controla a la vez las dos bases y el tráfico **en tiempo real**, el
dispositivo del votante o la coacción.

## 2. Prueba

1. Proceso sintético con **N = 20** votantes que votan **uno a uno, en un orden al azar que se guarda**, eligiendo
   también al azar entre dos opciones (el script guarda la tabla real en `.local/rnf11/`, nunca en el repositorio).
   Votar uno a uno es el peor caso: es cuando el orden de llegada más se parece al orden de participación.
2. Tras el escrutinio, con solo los datos de A, de B, de C y de A + B, el script intenta emparejar votante y opción con
   cada método:
   - orden físico de las filas de `votes` (A) frente al orden de `access_credentials.otp_sent_at`, de
     `voting_tokens.expires_at` y del orden físico de `voting_tokens` (B);
   - `sequence` de `audit_events` frente a cualquier orden o marca de tiempo de voter-access (notificaciones, códigos);
   - día de `participation.voted_on` (todos votan el mismo día);
   - identificadores y huellas compartidos entre bases;
   - líneas de log con hora, token, recibo u opción junto a una identidad.
3. Para cada método se cuenta cuántos emparejamientos acierta frente a la tabla real.

## 3. Criterio de aceptación

Para cada método, el script ordena a los votantes según lo que ve B (hora del código `access_credentials.otp_sent_at`,
caducidad del token `voting_tokens.expires_at`, orden físico de `voting_tokens`) y las opciones según lo que ve A (orden
físico de `votes`), empareja por posición y cuenta los aciertos frente a la tabla real. Ese número se compara con
10 000 permutaciones al azar de las mismas opciones (prueba de permutación): **p** = proporción de permutaciones con
tantos aciertos o más.

RNF-11 se **acepta** si:

- en **todos** los métodos, **p ≥ 0,01** (el emparejamiento no es mejor que el azar) y ningún método acierta a los 20;
- ningún log contiene token, recibo, opción u hora junto a una identidad;
- la checklist `voting-secrecy-guard` cumple en sus 11 puntos.

Punto que más puede fallar (mirarlo primero): el orden físico de `votes`/`audit_events.sequence` frente a horas de
envío de códigos en `access_credentials.otp_sent_at` o de notificaciones. Si se puede emparejar por ahí, RNF-11 **no se
cumple** en esa versión; se corrige y se repite entera, informando las dos.

## 4. Resultados

Pendiente (script `scripts/evaluation/rnf11-no-correlacion.mjs`, escrito el 04/12/2026; primera ejecución el 06/12/2026).
