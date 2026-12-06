# HU-GE-04 – Gestionar venta de entradas

## Historia
**Historia de usuario:** Como aficionado, quiero adquirir boletos para los partidos disponibles seleccionando una localidad del escenario, para asistir a los encuentros deportivos de mi interés.

**Criterios de aceptación:**
- El aficionado debe estar previamente registrado en el sistema.
- El partido debe estar previamente registrado y habilitado para la venta de entradas.
- El partido debe tener un escenario deportivo asignado.
- El escenario debe contar con localidades disponibles para el partido, no se puede vender mas de la capacidad máxima .
- El sistema debe permitir consultar los partidos que tienen venta de entradas habilitada.
- El sistema debe permitir seleccionar el partido al que el aficionado desea asistir.
- El sistema debe mostrar las localidades disponibles para el escenario donde se realizará el partido.
- El aficionado debe poder seleccionar la localidad correspondiente antes de realizar la compra.
- El sistema debe validar la disponibilidad de entradas para la localidad seleccionada.
- El boleto generado debe quedar asociado con el partido, la localidad seleccionada y el aficionado que realizó la compra.
- El sistema no debe permitir generar boletos para localidades que no correspondan al escenario donde se realizará el partido.
- El sistema no debe permitir vender entradas cuando se haya alcanzado la capacidad disponible de la localidad.
- El sistema debe permitir consultar los boletos adquiridos por un aficionado.
- El sistema debe permitir consultar los boletos vendidos para un partido.
- Cada boleto debe permitir identificar, como mínimo, el partido, la localidad y el aficionado asociado.
- Una vez realizada correctamente la compra, el sistema debe confirmar la generación del boleto.
- Si la compra no puede completarse, el sistema debe informar al aficionado el motivo correspondiente.
- Se debe permitir pagar de manera electrónica el boleto haciendo uso de Epayco o algún servicio de tercero parecido, según el método de pago seleccionado por el aficionado

## Dependencias
- Módulos previos: `fans`, `matches` (fase/tournament/venue), `venues`, `seating-zones` (GE-03), `tickets`, `tournament-venues`.
- Estado actual del código (revisado): `Ticket` guarda fan/match/seatingZone/price y `TicketsService` valida fan activo, localidad pertenece al venue del partido y capacidad. No existe “venta habilitada”, ni estado de pago, ni integración ePayco, ni consultas por fan/partido.
- Archivos compartidos a tocar al implementar (avisar al grupo): `src/matches/*` (entity/dto/mapper/service/controller/repository), `src/tickets/*` (entity/dto/mapper/service/controller/repository/module), `src/seating-zones/*` (consulta/activo), posible `src/fans/*` o `src/matches/*` para endpoints anidados, `src/migrations/*`, `src/app.module.ts`/nuevo módulo de integración de pago, `.env.example` (vars ePayco), `src/authorization/*` solo si se expone webhook público.

## Modelo
- `Match` (`matches`, existente):
  - **Cambio (migración):** `ticket_sales_enabled` BOOLEAN NOT NULL DEFAULT false.
  - No se hace backfill a `true` para partidos existentes (la mayoría terminados). Los nuevos se habilitan según regla de negocio.
- `Ticket` (`tickets`, existente): id, fanId, matchId, seatingZoneId, price, purchasedAt.
  - **Cambios (migración):** `status` (enum `PENDING`,`PAID`,`REJECTED`,`FAILED`,`EXPIRED` según decisión final; mínimo `PENDING`,`PAID`,`REJECTED`/`FAILED`), `payment_reference` nullable, `payment_gateway` nullable, `paid_at` nullable, `payment_response`/campos mínimos de auditoría nullable.
  - `price` se calcula en servidor desde `SeatingZone.price` al crear la compra; no se recibe del frontend.
- `SeatingZone`: usa `price`, `capacity`, `active`, `venueId`.
- Cupo ocupado = boletos del partido+localidad con estado `PENDING` o `PAID`. Los `PENDING` expirados se ignoran al contar cupo (regla barata por tiempo).

## Endpoints
| Método | Ruta | Body/Query | Éxito | Errores |
|---|---|---|---|---|
| POST | `/phases/:phaseId/matches` | agrega `ticketSalesEnabled?`, `venueId?` | 201 match | 400/404/409 existentes; coherencia flag/venue |
| PUT | `/matches/:id` | `ticketSalesEnabled?` y campos existentes | 200 match | 400/404/409 |
| GET | `/matches` | `?salesEnabled=true` (+filtros existentes) | 200 lista partidos habilitados | 400 |
| GET | `/matches/:id` | - | 200 match (incluye `ticketSalesEnabled`, `venueId`) | 400, 404 |
| GET | `/venues/:venueId/seating-zones` | `?active=true` | 200 localidades disponibles | 400, 404 venue |
| POST | `/tickets` | `{ fanId, matchId, seatingZoneId }` | 201 boleto `PENDING` + datos para iniciar pago ePayco | 400/404/409 con motivo |
| POST | `/tickets/payments/epayco/confirmation` | payload ePayco (`x_ref_payco`, `x_transaction_state`, firma, etc.) | 200 OK idempotente | 400 firma inválida; respuesta segura ante ref desconocida |
| GET | `/tickets` | `?fanId=<id>&matchId=<id>` | 200 lista | 400 |
| GET | `/fans/:fanId/tickets` | - | 200 boletos del aficionado | 400, 404 |
| GET | `/matches/:matchId/tickets` | - | 200 boletos del partido | 400, 404 |
| GET | `/tickets/:id` | - | 200 dto | 400, 404 |

Notas: rutas nuevas de consulta por fan/partido se justifican por criterios de aceptación. El webhook de ePayco debe ser público (sin auth JWT) pero validado por firma.

## Reglas de negocio
| # | Regla | Criterio de origen | Error si se incumple |
|---|---|---|---|
| R1 | `fanId` debe existir y estar activo. | Aficionado previamente registrado | 404 NOT_FOUND / 409 INVALID_STATE |
| R2 | `matchId` debe existir. | Partido previamente registrado | 404 NOT_FOUND |
| R3 | Venta habilitada solo si `ticketSalesEnabled===true` y `match.status===SCHEDULED`. | Partido habilitado para venta | 409 INVALID_STATE |
| R4 | El partido debe tener `venueId` no null. | Partido con escenario asignado | 409 INVALID_STATE |
| R5 | La localidad debe existir, estar activa y pertenecer al venue del partido. | Localidad corresponde al escenario | 404 NOT_FOUND / 409 INVALID_STATE |
| R6 | Deben existir localidades activas para el escenario del partido antes de vender. | Escenario con localidades disponibles | 409 INVALID_STATE |
| R7 | Disponibilidad: si `capacity` no es null, `ocupados < capacity`, donde ocupados = tickets del match+zona en `PENDING` (no expirado) o `PAID`. `PENDING` con antigüedad > `TICKET_PENDING_MINUTES` (env, default 15) se ignora al contar cupo. | No vender más de la capacidad máxima | 409 INVALID_STATE |
| R8 | El precio del boleto lo calcula el servidor con `SeatingZone.price`; el frontend no envía precio. | Integridad de compra | 400/IGNORAR campo |
| R9 | Al iniciar compra: crear ticket `PENDING` asociado a fan/match/seatingZone con precio calculado; iniciar transacción ePayco en modo pruebas con valor calculado; responder 201 confirmando generación/inicio. | Boleto asociado y confirmación de generación | 201; 409 si no se puede completar |
| R10 | Confirmación ePayco: webhook valida firma y datos; idempotente por referencia (`x_ref_payco`/id transacción). Aprobado => ticket `PAID`, guarda referencia y fecha. Rechazado/fallido => `REJECTED`/`FAILED` y libera cupo. | Pago electrónico real, confirmación persistida, no doble conteo | 200 idempotente; 400 firma inválida |
| R11 | Consultar boletos por aficionado y por partido. | Consultar boletos adquiridos por aficionado / vendidos para un partido | 200 |
| R12 | El DTO de boleto identifica mínimo partido, localidad y aficionado (además id, precio, estado, fecha). | Identificar partido, localidad y aficionado | 200/201 |
| R13 | Errores de negocio devuelven motivo claro en `message` con `errorCase` del proyecto. | Informar motivo cuando no se puede completar | 400/404/409 |

### Regla de habilitación de venta (Opción A/B refinado, confirmada)
- `ticketSalesEnabled` default `false`.
- En `POST /phases/:phaseId/matches`: si llega `venueId` y no se envía `ticketSalesEnabled`, se guarda `true`; si no hay `venueId`, `false`; si se envía explícito, se respeta (validando coherencia).
- En `PUT /matches/:id`: admin puede togglear `ticketSalesEnabled`; si se quita `venueId` => `false`; si se asigna venue y no se envía flag, mantener valor actual salvo que fuera null/false por no tener venue (definir comportamiento exacto en implementación, conservador).
- Venta solo con `ticketSalesEnabled===true`, `status===SCHEDULED`, `venueId!=null`, localidad válida/activa y cupo.

## Trazabilidad de criterios
| Criterio de aceptación (textual) | Cómo se cumple (endpoint / regla) |
|---|---|
| El aficionado debe estar previamente registrado en el sistema. | R1. |
| El partido debe estar previamente registrado y habilitado para la venta de entradas. | R2,R3; `ticketSalesEnabled` en Match. |
| El partido debe tener un escenario deportivo asignado. | R4. |
| El escenario debe contar con localidades disponibles para el partido, no se puede vender mas de la capacidad máxima . | R5,R6,R7. |
| El sistema debe permitir consultar los partidos que tienen venta de entradas habilitada. | GET `/matches?salesEnabled=true`. |
| El sistema debe permitir seleccionar el partido al que el aficionado desea asistir. | GET `/matches/:id` y listado filtrado. |
| El sistema debe mostrar las localidades disponibles para el escenario donde se realizará el partido. | GET `/venues/:venueId/seating-zones?active=true`. |
| El aficionado debe poder seleccionar la localidad correspondiente antes de realizar la compra. | POST `/tickets` con `seatingZoneId`. |
| El sistema debe validar la disponibilidad de entradas para la localidad seleccionada. | R7. |
| El boleto generado debe quedar asociado con el partido, la localidad seleccionada y el aficionado que realizó la compra. | R9,R12. |
| El sistema no debe permitir generar boletos para localidades que no correspondan al escenario donde se realizará el partido. | R5 (validación existente + activa). |
| El sistema no debe permitir vender entradas cuando se haya alcanzado la capacidad disponible de la localidad. | R7. |
| El sistema debe permitir consultar los boletos adquiridos por un aficionado. | GET `/fans/:fanId/tickets` (o `?fanId=`). |
| El sistema debe permitir consultar los boletos vendidos para un partido. | GET `/matches/:matchId/tickets` (o `?matchId=`). |
| Cada boleto debe permitir identificar, como mínimo, el partido, la localidad y el aficionado asociado. | R12. |
| Una vez realizada correctamente la compra, el sistema debe confirmar la generación del boleto. | R9 (201). |
| Si la compra no puede completarse, el sistema debe informar al aficionado el motivo correspondiente. | R13. |
| Se debe permitir pagar de manera electrónica el boleto haciendo uso de Epayco o algún servicio de tercero parecido, según el método de pago seleccionado por el aficionado | R9,R10 (ePayco real modo pruebas, webhook confirmación, llaves en env). |

## Casos límite
- Partido sin venue / venta deshabilitada / estado distinto de SCHEDULED.
- Localidad inexistente, inactiva o de otro venue.
- Capacidad llena (PENDING no expirado + PAID).
- Compra concurrente en última entrada (validación en transacción/chequeo atómico según implementación).
- Pago rechazado/fallido => ticket no queda como pagado y libera cupo.
- Webhook duplicado => idempotente, no doble confirmación.
- Webhook firma inválida => rechazado.
- PENDING expirado no bloquea cupo (conteo por tiempo).
- Cambio de precio de localidad: ticket conserva precio calculado al comprar.
- Fan inactivo.

## Frontend
- Interfaz requerida por alcance, pero esta entrega implementa backend/API. La UI consumirá estos endpoints.

## Preguntas abiertas
- [PENDIENTE] Confirmar comportamiento exacto de `ticketSalesEnabled` en PUT cuando se asigna/quita venue (propuesta conservadora arriba).
- [PENDIENTE] Campos exactos ePayco (firma `x_signature`, `x_ref_payco`, `x_transaction_id`, estados) y flujo de inicio (checkout/session) según credenciales de pruebas del profesor.
- [PENDIENTE] ¿`POST /tickets` recibe `fanPaymentMethodId`/medio seleccionado o el medio se elige en checkout ePayco? Criterio pide “según el método de pago seleccionado por el aficionado”; conciliar con flujo real ePayco.
- [PENDIENTE] `TICKET_PENDING_MINUTES` (propuesta 15-30) en variable de entorno.
- [PENDIENTE] Estados finales de ticket y transiciones permitidas (`EXPIRED` automático solo lógico al consultar cupo o también persistido).
- [PENDIENTE] Exponer webhook público y excluirlo de auth/guards, manteniendo validación de firma ePayco.
- [PENDIENTE] Si el conteo por expiración requiere lógica compleja o job, dejar como mejora pendiente (no implementar cron). 

## Mejora pendiente (no implementar si complica)
- Job/cron para marcar `PENDING` expirados como `EXPIRED` en BD. Alternativa barata aceptada: ignorarlos al contar cupo por `createdAt/purchasedAt + TICKET_PENDING_MINUTES`.
