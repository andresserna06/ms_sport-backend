# HU-GE-04 - Gestionar venta de entradas

## Historia
**Historia de usuario:** Como aficionado, quiero adquirir boletos para los partidos disponibles seleccionando una localidad del escenario, para asistir a los encuentros deportivos de mi interes.

**Criterios de aceptacion (resumen):** aficionado registrado/activo; partido registrado con venta habilitada y escenario; localidades activas/disponibles con cupo; consultar partidos con venta habilitada y localidades del escenario; seleccionar partido/localidad; validar disponibilidad; boleto asociado a partido/localidad/aficionado; no vender fuera de escenario/cupo; consultar boletos por aficionado y por partido; boleto identifica minimo partido/localidad/aficionado; confirmar generacion o informar motivo; pago electronico con ePayco/tercero segun metodo de pago.

## Dependencias
- Modulos: `fans`, `matches`, `venues`, `seating-zones` (GE-03), `fan-payment-methods`/`payment-methods` (GC-10), `tickets`, `payments`.
- Compartidos tocados: `src/matches/*`, `src/tickets/*`, `src/payments/*`, `src/migrations/20261206150000-AddGe04TicketSalesAndPayments.ts`, `postman/ms-sport-entities.postman_collection.json`, `.env.example`.

## Modelo
- `Match`: agrega `ticket_sales_enabled` BOOLEAN NOT NULL DEFAULT false.
- `Ticket`: agrega `fan_payment_method_id` (FK), `status` enum `PENDING|PAID|REJECTED|FAILED`, `payment_reference` nullable, `payment_gateway` nullable, `paid_at` nullable, `payment_response_code` nullable. `price` lo calcula el servidor desde `SeatingZone.price`.
- Cupo ocupado = tickets del match+zona con estado `PAID` o `PENDING` no expirado (`purchased_at >= now - TICKET_PENDING_MINUTES`).

## Endpoints
| Metodo | Ruta | Auth | Body/Query | Exito | Errores |
|---|---|---|---|---|---|
| PATCH | `/matches/:id` | JWT+permiso | `venueId?` (number|null), `ticketSalesEnabled?`, otros campos | 200 match | 400/404/409 |
| PATCH | `/matches/:id/ticket-sales/enable` | JWT+permiso | - | 200 match | 400/404/409 |
| PATCH | `/matches/:id/ticket-sales/disable` | JWT+permiso | - | 200 match | 400/404 |
| GET | `/matches?salesEnabled=true` | JWT+permiso | query | 200 lista | 400 |
| GET | `/venues/:venueId/seating-zones?active=true` | JWT+permiso | query | 200 localidades | 400/404 |
| POST | `/tickets` | JWT+permiso | `{fanId,matchId,seatingZoneId,fanPaymentMethodId}` | 201 `{ticket,payment}` | 400/404/409 |
| GET | `/tickets?fanId=&matchId=` | JWT+permiso | query | 200 lista | 400/404 |
| GET | `/fans/:fanId/tickets` | JWT+permiso | - | 200 lista | 400/404 |
| GET | `/matches/:matchId/tickets` | JWT+permiso | - | 200 lista | 400/404 |
| GET | `/tickets/:id` | JWT+permiso | - | 200 ticket | 400/404 |
| DELETE | `/tickets/:id` | JWT+permiso | - | 204 | 400/404/409 (bloqueado si `PENDING` o `PAID`) |
| POST | `/payments/webhooks/epayco` | Publico (`@Public`) | payload ePayco | 200 ACK | 400 firma invalida; ref desconocida => 200 ACK ignorado |
| POST | `/payments/fake/confirm` | Publico (`@Public`) | `{reference,status}` | 200 ACK | 400 si provider != fake / payload invalido |

No se expone `PUT /tickets` (la compra se crea; el estado cambia por webhook/confirmacion).

## Reglas de negocio (confirmadas)
| # | Regla | Error |
|---|---|---|
| R1 | `fanId` existe y esta activo. | 404/409 |
| R2 | `matchId` existe. | 404 |
| R3 | Venta solo si `match.ticketSalesEnabled===true` y `match.status===SCHEDULED`. | 409 `INVALID_STATE` |
| R4 | El partido debe tener `venueId`. | 409 |
| R4b | Al editar partido: si se asigna `venueId` a un partido que no tenia y no se envia `ticketSalesEnabled`, se habilita (true). Si se quita `venueId` (null), se fuerza `false`. Si el admin envia el flag explicitamente, se respeta. Enable explicito requiere venue. | 400/409 |
| R5 | Localidad existe, `active===true` y pertenece al venue del partido. | 404/409 |
| R6 | Cupo: si hay `capacity`, `ocupados < capacity`; ocupados = `PAID` + `PENDING` no expirado (`TICKET_PENDING_MINUTES`, default 15). | 409 |
| R7 | Precio lo calcula servidor desde `SeatingZone.price`; no se recibe del cliente. | N/A |
| R8 | `fanPaymentMethodId` obligatorio; debe existir, pertenecer al fan y estar activo. | 400/404/409 |
| R9 | Solo `CARD` soportado para compra electronica. `PSE` => 400 `INVALID_OPERATION`. | 400 `INVALID_OPERATION` |
| R10 | Compra crea ticket `PENDING`, inicia pago por gateway, guarda referencia. Si inicio gateway falla => ticket `FAILED`. Respuesta 201 con `{ticket,payment}`. | 201/409 |
| R11 | Webhook ePayco: valida firma (configurable), actualiza por referencia, idempotente. Ref desconocida => 200 ACK + log (no 404). `APPROVED->PAID`, `REJECTED/FAILED/PENDING` mapeados. | 200/400 |
| R12 | Gateway fake permite simular confirmacion con `POST /payments/fake/confirm` (solo `PAYMENT_GATEWAY_PROVIDER=fake`) para probar flujo completo. | 200/400 |
| R13 | `DELETE /tickets/:id` bloqueado para `PAID` o `PENDING`. | 409 |
| R14 | Listados por aficionado/partido validan existencia del fan/partido. | 404 |

## Seguridad / configuracion
- Endpoints de negocio protegidos por `RemotePermissionGuard` (JWT ms_security). Webhooks/confirmacion fake marcados `@Public()`.
- Variables (`.env.example`, sin secretos): `PAYMENT_GATEWAY_PROVIDER`, `PUBLIC_BASE_URL`, `EPAYCO_PUBLIC_KEY`, `EPAYCO_PRIVATE_KEY` (no usada para firma webhook), `EPAYCO_P_CUST_ID`, `EPAYCO_P_KEY`, `EPAYCO_TEST`, `EPAYCO_RESPONSE_URL`, `TICKET_PENDING_MINUTES`.
- Firma ePayco real: `SHA256(p_cust_id_cliente^p_key^x_ref_payco^x_transaction_id^x_amount^x_currency_code)` con comparacion timing-safe. En provider `epayco` la firma se valida siempre (firma invalida => 400, no muta ticket). Ref desconocida => 200 ACK + log. Idempotente; ticket `PAID` no retrocede.
- Monto confirmado debe coincidir con `ticket.price`. Estados por `x_cod_response`: 1=PAID, 2=REJECTED, 3=PENDING, 4=FAILED.
- Se guarda `epaycoRefPayco` (`x_ref_payco`), `paymentTransactionId`, `paymentResponseCode`, `paymentConfirmedByEpayco`, `paymentConfirmedAt`.
- `GET /payments/status/:reference`: consulta de solo lectura para frontend; nunca marca pago.

## Trazabilidad
- Criterios de venta habilitada/escenario/localidades/cupo: R3-R6, endpoints matches/seating-zones.
- Seleccion partido/localidad y boleto asociado: POST `/tickets`, R5-R10.
- Consultas por aficionado/partido y detalle minimo: GETs + `TicketResponseDto`.
- Confirmacion/motivo: respuesta 201/errores `ApplicationException`; webhook actualiza estado.
- Pago electronico ePayco/tercero segun metodo: gateway intercambiable (`epayco|fake`), R8-R12.

## Pruebas minimas (G6)
- Unit: `tickets.service.spec.ts` (compra CARD, PSE rechazado, cupo, venta deshabilitada, zona inactiva, metodo ajeno/inactivo, delete bloqueado, gateway fail).
- Unit: `payment-webhook.service.spec.ts` (aprobado, ref desconocida ACK, idempotencia, fake-only, firma invalida).
- Integracion/manual: crear fan+payment method CARD, habilitar venta match con venue/zona activa, POST `/tickets`, confirmar por `/payments/fake/confirm`, consultar por fan/partido.

## Pendientes
- Confirmar formula de firma ePayco con credenciales de prueba.
- Definir si se agrega `EXPIRED` persistido por job (no implementar; cupo ya se libera por ventana de tiempo).
- Permisos nuevos en ms_security para endpoints de tickets/pagos/webhook si aplica.
