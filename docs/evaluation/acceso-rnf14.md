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

Pendiente (script `scripts/evaluation/rnf14-acceso.mjs`, escrito el 04/12/2026; primera ejecución el 06/12/2026).
