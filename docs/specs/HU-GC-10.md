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
- Módulos previos: `fans`, `payment-methods` (catálogo), `fan-payment-methods`, `bets` (referencia `fan_payment_method` con FK RESTRICT).
- Estado actual: `PaymentMethod` tiene `type` enum cerrado (`CARD`,`PSE`), único y no editable; no tiene `name` ni `active`. `FanPaymentMethod` tiene `fanId`, `paymentMethodId`, `alias` (nombre personal), `reference` (obligatoria, no sensible), `active`.
- Archivos compartidos a tocar al implementar (avisar): `src/migrations/*`, `src/payment-methods/*`, `src/fan-payment-methods/*`. No tocar `fans` ni `app.module.ts`.

## Modelo
- `PaymentMethod` (`payment_methods`): `id`, `type` enum(`CARD`,`PSE`) NOT NULL UNIQUE. Catálogo cerrado; no editable.
- `FanPaymentMethod` (`fan_payment_methods`): `id`, `fanId`, `paymentMethodId`, `alias` (texto, nombre personal, obligatorio), `reference` (varchar, obligatorio, no sensible), `active` boolean default true.
- Restricciones: UNIQUE(`fan_id`,`payment_method_id`,`reference`); FK `fan_id` y `payment_method_id` RESTRICT.
- No almacenar datos sensibles (PAN completo, CVV, expiración). La “etiqueta bonita” la maneja el frontend; `alias` es el nombre personal del aficionado.

## Endpoints
| Método | Ruta | Body/Query | Éxito | Errores |
|---|---|---|---|---|
| POST | `/payment-methods` | `{ type }` | 201 `PaymentMethodResponseDto` | 400 tipo inválido, 409 ALREADY_EXISTS |
| GET | `/payment-methods` | - | 200 lista | - |
| GET | `/payment-methods/:id` | - | 200 dto | 400, 404 |
| PUT | `/payment-methods/:id` | `{}` | 400 (type no editable) | 400 INVALID_OPERATION, 404 |
| DELETE | `/payment-methods/:id` | - | 204 | 400, 404, 409 INVALID_STATE si está en uso |
| POST | `/fan-payment-methods` | `{ fanId, paymentMethodId, alias, reference }` | 201 dto | 400 validación/tipo, 404, 409 duplicado, 409 fan inactivo |
| GET | `/fan-payment-methods` | `?fanId=` | 200 lista | 400 |
| GET | `/fans/:fanId/payment-methods` | - | 200 lista del aficionado | 400, 404 |
| GET | `/fan-payment-methods/:id` | - | 200 dto | 400, 404 |
| PUT | `/fan-payment-methods/:id` | `{ fanId, paymentMethodId, alias, reference, active? }` | 200 dto | 400/404/409 |
| PATCH | `/fan-payment-methods/:id/deactivate` | - | 200 dto (`active=false`) | 400, 404 |
| DELETE | `/fan-payment-methods/:id` | - | 204 | 400, 404, 409 INVALID_STATE si tiene apuestas asociadas |

## Reglas de negocio
| # | Regla | Criterio de origen | Error si se incumple |
|---|---|---|---|
| R1 | `fanId` debe existir. | Aficionado previamente registrado | 404 NOT_FOUND |
| R2 | `paymentMethodId` debe existir y su `type` es del catálogo cerrado. | Método de pago válido | 404 NOT_FOUND |
| R3 | El método registrado pertenece al aficionado; no se usa método de otro aficionado. | Asociado al aficionado / no usar de otro | 409 INVALID_STATE (uso indebido) |
| R4 | Validación por `type` (nunca por nombre): `CARD` => `reference` exactamente 4 dígitos; `PSE` => `reference` texto no vacío (nombre del banco). `alias` obligatorio. | Validar datos obligatorios según tipo | 400 INVALID_OPERATION |
| R5 | No duplicar para mismo fan + método + reference. | Sin duplicados inválidos | 409 ALREADY_EXISTS |
| R6 | Fan activo para nuevas asociaciones. | Consistencia | 409 INVALID_STATE |
| R7 | Desactivar permitido. Eliminar bloqueado si hay apuestas/restricciones; no borra operaciones previas (FK RESTRICT). | Eliminar/desactivar cuando no existan restricciones | 409 INVALID_STATE |
| R8 | `PaymentMethod.type` es único y no editable. | Integridad catálogo | 409/400 |

## Trazabilidad de criterios
| Criterio de aceptación (textual) | Cómo se cumple (endpoint / regla) |
|---|---|
| Aficionado previamente registrado | R1 |
| Registrar uno o varios métodos de pago para un aficionado | POST `/fan-payment-methods` (R2,R4,R5,R6) |
| Cada método asociado al aficionado correspondiente | `fanId` + R3 |
| Consultar métodos registrados por el aficionado | GET `/fans/:fanId/payment-methods`, GET `/fan-payment-methods?fanId=` |
| Actualizar información cuando corresponda | PUT `/fan-payment-methods/:id` |
| Eliminar o desactivar cuando no existan restricciones | DELETE/PATCH deactivate (R7) |
| Validar datos obligatorios según tipo | R4 (mapa por `type`) |
| No utilizar método que no pertenezca al aficionado | R3; `BetsService` valida pertenencia |
| Eliminación no elimina operaciones previas | R7 (FK RESTRICT) |
| Cambios almacenados correctamente | Persistencia + DTO |

## Casos límite
- Fan inexistente/inactivo.
- `paymentMethodId` inexistente o tipo no soportado.
- CARD reference no numérica o distinta de 4 dígitos.
- PSE reference vacía.
- Duplicado mismo fan+método+reference.
- Eliminar con apuesta asociada (409).
- Desactivar idempotente.
- Update de catálogo rechazado (type no editable).

## Frontend
- Sin pantalla (solo backend/Postman).

## Preguntas abiertas
- [PENDIENTE] Restringir mutaciones de `/payment-methods` a `ADMINISTRADOR` depende de configuración de permisos en ms_security (no se enforcea por rol en ms_sports).
- [PENDIENTE] `docs/historias-usuario.md` marca GC-10 fuera de alcance; actualizar cuando se confirme (entrega 3 incluye GC-08 a GC-11).
