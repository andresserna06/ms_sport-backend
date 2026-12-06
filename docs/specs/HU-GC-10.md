# HU-GC-10 – Gestionar métodos de pago

## Historia
**Historia de usuario:** Como aficionado, quiero gestionar mis métodos de pago, para disponer de diferentes opciones al momento de realizar operaciones dentro de la plataforma.

**Criterios de aceptación:**
- El aficionado debe estar previamente registrado en el sistema.
- El sistema debe permitir registrar uno o varios métodos de pago para un aficionado.
- Cada método de pago debe quedar asociado con el aficionado correspondiente.
- El sistema debe permitir consultar los métodos de pago registrados por el aficionado.
- Se debe permitir actualizar la información de un método de pago cuando corresponda.
- Se debe permitir eliminar o desactivar un método de pago cuando no existan restricciones que lo impidan.
- El sistema debe validar los datos obligatorios según el tipo de método de pago registrado.
- No se debe permitir utilizar un método de pago que no pertenezca al aficionado.
- La eliminación de un método de pago no debe eliminar las operaciones realizadas previamente con dicho método.
- Los cambios realizados deben quedar almacenados correctamente.

## Dependencias
- Historias/módulos previos: `fans` (existe), `payment-methods` catálogo (existe), `fan-payment-methods` CRUD base (existe), `bets` (existe y referencia `fan_payment_method` con FK RESTRICT).
- Estado actual del código (revisado): ya existen `PaymentMethod` (`name`, `active`) y `FanPaymentMethod` (`fanId`, `paymentMethodId`, `alias` nullable, UNIQUE fanId+paymentMethodId). `BetsService` ya valida que el método pertenezca al aficionado que apuesta.
- Archivos compartidos a tocar al implementar (avisar al grupo): `src/migrations/*` (nueva migración), `src/fan-payment-methods/*` (entity, dtos, mapper, service, controller, repository, module), posible `src/fans/*` o `src/fan-payment-methods/*` para endpoint por fan, posible ajuste menor en `src/payment-methods/*` solo si se redefine el catálogo. No tocar `app.module.ts` si no es necesario.

## Modelo
- `PaymentMethod` (`payment_methods`, existente): id, name, active. Se mantiene como catálogo. Propuesta: tipos/nombres soportados `CARD` y `PSE` (normalizados).
- `FanPaymentMethod` (`fan_payment_methods`, existente): id, fanId, paymentMethodId, alias, más relación a Fan/PaymentMethod/Bet.
  - **Cambios propuestos (migración):**
    - `reference` VARCHAR(120) NOT NULL: referencia no sensible (token/identificador enmascarado; nunca PAN/CVV).
    - `active` BOOLEAN NOT NULL DEFAULT true: permite desactivar.
    - (opcional según decisión) `type` ENUM(`CARD`,`PSE`) o usar el tipo del `PaymentMethod` catálogo.
  - Restricciones: UNIQUE existente (`fanId`,`paymentMethodId`) se mantiene salvo decisión de permitir varios del mismo tipo con distinta referencia; FK `fan_id` y `payment_method_id` RESTRICT.
- No almacenar datos sensibles de tarjeta (PAN completo, CVV, fecha de expiración completa).

## Endpoints
| Método | Ruta | Body/Query | Éxito | Errores |
|---|---|---|---|---|
| POST | `/fan-payment-methods` | `{ fanId, paymentMethodId, alias, reference }` | 201 `FanPaymentMethodResponseDto` | 400 validación/INVALID_OPERATION (datos obligatorios por tipo), 404 fan o método no existe, 409 ALREADY_EXISTS duplicado, 409 INVALID_STATE fan o método inactivo |
| GET | `/fan-payment-methods` | `?fanId=<id>` (filtro) | 200 lista | 400 id inválido |
| GET | `/fans/:fanId/payment-methods` | - | 200 lista del aficionado | 400, 404 fan |
| GET | `/fan-payment-methods/:id` | - | 200 dto | 400, 404 |
| PUT | `/fan-payment-methods/:id` | `{ fanId, paymentMethodId, alias, reference, active? }` | 200 dto | 400/404/409 mismos; no permitir uso/reasignación inconsistente |
| PATCH | `/fan-payment-methods/:id/deactivate` | - | 200 dto (`active=false`) | 400, 404 |
| DELETE | `/fan-payment-methods/:id` | - | 204 | 400, 404, 409 INVALID_STATE si tiene apuestas u operaciones asociadas (mensaje claro) |

Notas: las rutas base coinciden con el mapa de `api-rest` (CRUD básico). Se agrega `GET /fans/:fanId/payment-methods` y `PATCH /deactivate` para cumplir “consultar por aficionado” y “desactivar”.

## Reglas de negocio
| # | Regla | Criterio de origen | Error si se incumple |
|---|---|---|---|
| R1 | `fanId` debe existir. | Aficionado previamente registrado | 404 NOT_FOUND |
| R2 | `paymentMethodId` debe existir. | Método de pago válido/registrable | 404 NOT_FOUND |
| R3 | El método de pago del aficionado pertenece solo a ese aficionado; no se permite usar/asignar uno de otro aficionado. | Asociado al aficionado correspondiente / no usar método de otro aficionado | 409 INVALID_STATE (uso indebido) / 404 en recurso ajeno según caso |
| R4 | Datos obligatorios según tipo: `alias` y `reference` requeridos, no vacíos (trim), longitud máxima definida. `CARD`: referencia no sensible/enmascarada. `PSE`: referencia/identificador no sensible. No aceptar PAN/CVV. | Validar datos obligatorios según tipo | 400 (validación DTO) o 400 INVALID_OPERATION |
| R5 | No duplicar la asociación para el mismo aficionado según restricción definida (mínimo UNIQUE fanId+paymentMethodId). | Registrar uno o varios sin duplicados inválidos | 409 ALREADY_EXISTS |
| R6 | Solo fan activo y método de pago activo pueden usarse en nuevas asociaciones. | Consistencia de estado | 409 INVALID_STATE |
| R7 | Desactivar permitido. Eliminar/desactivar bloqueado cuando existan restricciones (apuestas asociadas). La eliminación no borra operaciones previas; la FK RESTRICT lo garantiza. | Eliminar o desactivar cuando no existan restricciones / no eliminar operaciones previas | 409 INVALID_STATE con mensaje indicando la restricción |
| R8 | Actualización solo de datos permitidos y manteniendo pertenencia al aficionado; cambios persistidos. | Actualizar información cuando corresponda / cambios almacenados | 400/404/409 según caso |

## Trazabilidad de criterios
| Criterio de aceptación (textual) | Cómo se cumple (endpoint / regla) |
|---|---|
| El aficionado debe estar previamente registrado en el sistema. | R1; POST/GET por fan validan existencia de fan (404). |
| El sistema debe permitir registrar uno o varios métodos de pago para un aficionado. | POST `/fan-payment-methods` (R2,R4,R5,R6). |
| Cada método de pago debe quedar asociado con el aficionado correspondiente. | Campo `fanId` en entidad/DTO/respuesta; R3. |
| El sistema debe permitir consultar los métodos de pago registrados por el aficionado. | GET `/fans/:fanId/payment-methods` y GET `/fan-payment-methods?fanId=`. |
| Se debe permitir actualizar la información de un método de pago cuando corresponda. | PUT `/fan-payment-methods/:id` (R4,R8). |
| Se debe permitir eliminar o desactivar un método de pago cuando no existan restricciones que lo impidan. | DELETE `/fan-payment-methods/:id`, PATCH `/fan-payment-methods/:id/deactivate` (R7). |
| El sistema debe validar los datos obligatorios según el tipo de método de pago registrado. | R4; validación DTO + service. |
| No se debe permitir utilizar un método de pago que no pertenezca al aficionado. | R3; `BetsService` ya valida pertenencia; se mantiene/refuerza. |
| La eliminación de un método de pago no debe eliminar las operaciones realizadas previamente con dicho método. | R7; FK RESTRICT evita borrar en cascada; si hay apuestas se rechaza. |
| Los cambios realizados deben quedar almacenados correctamente. | Persistencia TypeORM + respuestas DTO; pruebas/colección. |

## Casos límite
- Fan inexistente o inactivo.
- Payment method (catálogo) inexistente o inactivo.
- `alias`/`reference` vacíos o solo espacios.
- Tipo no soportado / datos no correspondientes al tipo.
- Duplicado para el mismo aficionado.
- Eliminar método con apuestas asociadas (409, apuestas intactas).
- Desactivar método ya desactivado (idempotente 200).
- Intento de apostar con método de otro fan (rechazado por bets/service).
- Reasignación de `fanId` en update (rechazar o restringir según decisión).

## Frontend
- Sin pantalla (solo backend/Postman). GE-04 usa el contexto de compra; el pago real ePayco no se implementa en GC-10.

## Preguntas abiertas
- [PENDIENTE] Confirmar modelo exacto: ¿el “tipo” vive en `PaymentMethod` catálogo o como campo `type` en `FanPaymentMethod`? Propuesta: catálogo define tipo (`CARD`/`PSE`) y `FanPaymentMethod` guarda `alias` + `reference` + `active`.
- [PENDIENTE] Lista cerrada de tipos y validación exacta por tipo (propuesta inicial: `CARD` y `PSE`, ambos con alias y reference no sensible).
- [PENDIENTE] Unicidad: mantener UNIQUE(fanId,paymentMethodId) o permitir varios registros del mismo tipo con distinta reference.
- [PENDIENTE] Confirmar campo `active` en `fan_payment_methods` (no existe hoy) y migración asociada.
- [PENDIENTE] `docs/historias-usuario.md` marca GC-10 fuera de alcance; actualizar cuando se confirme (entrega 3 incluye GC-08 a GC-11).
- [PENDIENTE] Si se agrega `PATCH /deactivate`, ¿también `PATCH /activate` por simetría?
