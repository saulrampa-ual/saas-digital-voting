# RNF-14 · Seguridad de acceso

Protocolo y criterio **fijados el 04/12/2026, antes de medir**. **Decisión del autor (04/12/2026): HTTPS queda fuera**
(opción B de `plan-must-parciales.md`): el sistema se ejecuta y se evalúa en local sin despliegue (D-53), así que RNF-14
**no puede quedar «aceptado»**; como mucho, «evidencia parcial» con el resto de controles medidos.

## 1. Controles y cómo se comprueban

| Control | Gestión (Keycloak, realm evaluado) | Votante (voter-access) |
| --- | --- | --- |
| Contraseña guardada como huella con sal | Algoritmo del realm por la API de administración | No aplica (sin contraseña) |
| Política de contraseña | Longitud mínima 12 y demás reglas del realm | No aplica |
| Bloqueo tras 5 intentos fallidos | 5 contraseñas erróneas → cuenta bloqueada | 5 códigos erróneos → bloqueo (ya medido) |
| Segundo factor | Código por correo obligatorio; **sin** el subflujo de código fijo de RNF-4 (D-61) | Código por correo de un solo uso (ya medido) |
| Caducidad | Token de 5 min, sesión de 30 min de inactividad y 8 h máximo | Código de 10 min; token de voto de un solo uso |
| HTTPS | **No evaluado (limitación)** | **No evaluado (limitación)** |

## 2. Criterio

RNF-14 queda en **«evidencia parcial»** si todos los controles de la tabla (salvo HTTPS) se cumplen en el realm y la
versión evaluados; si alguno falla, **«no se cumple»** con el motivo, se corrige y se repite.

## 3. Resultados

| Ejecución | Fecha | Commit | Válida | Resultado |
| --- | --- | --- | --- | --- |
| — | 07/12/2026 | anterior a `4d139b1` | — | **Abortada** por un error del script (token de administración de Keycloak de 60 s caducado antes de consultar el bloqueo); no escribió resultado. Corregido en `4d139b1` |
| 1 | 07/12/2026 | `4d139b1` | Sí | **Evidencia parcial**: todos los controles se cumplen salvo HTTPS |

Detalle de la ejecución 1: K1 contraseñas con argon2 (5 iteraciones); K2 política de 12 caracteres, distinta del
usuario y del correo, historial de 3; K3 protección de fuerza bruta activa con 5 fallos, y en vivo los 5 intentos
erróneos se rechazan y la contraseña correcta también (cuenta bloqueada, `numFailures = 5`); K4 el código por correo es
obligatorio en el flujo y no queda el subflujo ni el rol de RNF-4, y en vivo la contraseña correcta lleva al paso del
código; K5 token de acceso de 300 s (comprobado en un token real), sesión inactiva 30 min y máxima 8 h. HTTPS queda
como limitación (opción B de `plan-must-parciales.md`). Resultado: `resultados-rnf14/ejecucion-1.json`.
