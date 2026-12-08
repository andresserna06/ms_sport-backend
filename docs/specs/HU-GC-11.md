# HU-GC-11 – Gestionar apuestas sobre partidos

## Historia

**Fuente:** Anexo 3, Módulo Gestión de Competencias. (No está en `docs/historias-usuario.md`: ese archivo y `AGENTS.md` la marcan **fuera de alcance**. Ver P0 en Preguntas abiertas.)

**Historia de usuario:** Como aficionado, quiero realizar apuestas sobre los partidos disponibles utilizando uno de mis métodos de pago y consultar posteriormente su liquidación, para conocer el resultado de mi apuesta y el valor correspondiente en caso de resultar ganadora.

**Criterios de aceptación** (numerados para la trazabilidad):

- C1. El aficionado debe estar previamente registrado en el sistema.
- C2. El partido debe estar previamente registrado y habilitado para recibir apuestas.
- C3. El sistema debe permitir consultar los partidos disponibles para apostar.
- C4. El aficionado debe poder seleccionar el partido sobre el cual desea realizar la apuesta.
- C5. El sistema debe permitir registrar la selección realizada, el valor apostado y la cuota correspondiente.
- C6. La apuesta debe quedar asociada con el aficionado y el partido seleccionados.
- C7. El aficionado debe seleccionar uno de sus métodos de pago registrados para realizar la apuesta.
- C8. No se debe permitir utilizar un método de pago perteneciente a otro aficionado.
- C9. El sistema debe validar que el valor de la apuesta cumpla con las condiciones establecidas.
- C10. No se deben permitir nuevas apuestas cuando el partido haya iniciado o cuando las apuestas se encuentren cerradas.
- C11. La cuota de la apuesta debe quedar almacenada al momento de realizarla y no debe modificarse posteriormente.
- C12. El aficionado debe poder consultar las apuestas realizadas y el estado de cada una.
- C13. El administrador deportivo debe poder consultar las apuestas realizadas sobre un partido.
- C14. Una apuesta registrada no debe poder modificarse después de que el partido haya iniciado.
- C15. La cancelación de una apuesta solo debe permitirse cuando las reglas establecidas lo permitan.
- C16. La apuesta solo debe poder liquidarse cuando el partido haya finalizado y tenga un resultado oficial registrado.
- C17. Al finalizar el partido, el sistema debe comparar la selección realizada por el aficionado con el resultado oficial.
- C18. Si la selección coincide con el resultado correspondiente, la apuesta debe quedar en estado ganada.
- C19. Si la selección no coincide, la apuesta debe quedar en estado perdida.
- C20. Si el partido es cancelado o se presenta una condición que invalide la apuesta, debe quedar anulada, según las reglas establecidas.
- C21. Para una apuesta ganadora, valor a pagar = valor apostado × cuota.
- C22. Para una apuesta perdida, el valor a pagar es cero.
- C23. Para una apuesta anulada, se devuelve el valor originalmente apostado.
- C24. La liquidación usa la cuota registrada al momento de apostar.
- C25. Una misma apuesta no debe poder liquidarse más de una vez.
- C26. Una vez liquidada, se almacena el estado final y el valor pagado o devuelto.
- C27. El aficionado debe poder consultar el resultado y la liquidación de sus apuestas.
- C28. El sistema debe notificar al aficionado cuando una apuesta sea registrada y cuando sea liquidada.

> **Nota del analista:** esta especificación deja **propuestas** (marcadas así) para que el grupo pueda decidir rápido, pero ninguna regla que no esté en la historia, el código o `reglas-dominio` se da por resuelta: todas están en **Preguntas abiertas** (P0–P13). No se debe implementar hasta cerrarlas.

## Estado real del código (evidencia)

| Necesidad | Qué existe hoy (rama `feature/bets`) | Consecuencia |
|---|---|---|
| Apuesta | `src/bets/entities/bet.entity.ts`: tabla `bets` con `fan_id`, `match_id`, `fan_payment_method_id`, `amount decimal(10,2)`, `placed_at` (`@CreateDateColumn`). FK `RESTRICT` a `fans`, `matches`, `fan_payment_methods`. Creada en `src/migrations/1795392000000-CreateFullModel.ts` | **No hay** selección, cuota, estado, valor liquidado ni fechas de liquidación/cancelación. Hace falta migración |
| CRUD actual de apuestas | `src/bets/controllers/bets.controller.ts`: `POST/GET /bets`, `GET/PUT/DELETE /bets/:id`. `CreateBetDto` recibe `fanId` en el body y `amount` con `@Min(0)` (acepta 0). `UpdateBetDto extends CreateBetDto` (PUT reemplaza todo, incluso `fanId` y `matchId`) | El aficionado podría apostar a nombre de otro (`fanId` del body) → choca con C1/C8. Un PUT podría cambiar partido o aficionado → choca con C6/C11/C14. Hay que rediseñar el contrato (P1) |
| Reglas actuales en `BetsService` | `assertFanIsActive` (fan inactivo → 409) y `assertPaymentMethodBelongsToFan` (`fanPaymentMethod.fanId !== dto.fanId` → 409 `INVALID_STATE`). **No** valida que el método de pago esté `active`, ni el estado del partido | Se reutilizan; se agregan validaciones de método activo y de partido |
| Quién más usa `Bet` | `src/matches/repositories/match-dependencies.typeorm.adapter.ts` (un partido con apuestas no se elimina); `src/notifications/repositories/match-notification-recipients.typeorm.provider.ts` (los apostadores reciben correos de anotación y de fin de partido); relaciones inversas en `Fan`, `Match`, `FanPaymentMethod` | Los nuevos campos no rompen esos usos (solo leen `matchId` y `fan`). Si se decide que las apuestas `CANCELLED` no cuentan como destinatarios, habría que tocar el provider de notificaciones (P12) |
| Métodos de pago (GC-10) | `FanPaymentMethod`: `fanId`, `paymentMethodId`, `alias`, `reference`, `active`. `PaymentMethod`: solo `type` (`CARD` / `PSE`), sin `active` (`src/payment-methods/entities/`). `FanPaymentMethodsService.findOne(id)` devuelve `{ id, fanId, paymentMethodId, alias, reference, active }`; `findByFanId(fanId)` lista los del aficionado; `GET /fans/:fanId/payment-methods` | "Es del aficionado" = `fanPaymentMethod.fanId === fan.id`; "está activo" = `fanPaymentMethod.active`. No hay `active` en el catálogo `PaymentMethod` |
| Partido | `MatchStatus` = `SCHEDULED`, `IN_PROGRESS`, `FINISHED`, `CANCELLED` (`src/matches/entities/match.entity.ts`). Resultado oficial = `homeScore` + `awayScore` (nullable). `PATCH /matches/:id/start` (SCHEDULED → IN_PROGRESS, en `matches.controller.ts`), `PUT /matches/:id/result` y `PATCH /matches/:id/finish` (en `src/scoring-events/controllers/match-results.controller.ts`; `finishMatch` exige `IN_PROGRESS` y ambos marcadores) | Hay un resultado oficial utilizable para liquidar. **No hay** campo de apuestas habilitadas/cerradas ni cuotas en el partido |
| Cancelación de partido | `CANCELLED` existe en el enum y se **consulta** en `matches.service.ts` y `match-results.service.ts`, pero **ningún endpoint ni service lo asigna** | C20 ("partido cancelado") no se puede disparar hoy. Ver P9 |
| Inicio del partido | `startMatch` solo cambia el estado; no guarda hora real de inicio. `scheduledAt` es la hora programada | "Partido iniciado" debe definirse con estado y/o `scheduledAt` (P4) |
| Identidad del usuario | `src/authentication/`: `AuthenticatedUserGuard` + `@CurrentUser()` → `{ id, email, name, roles }` desde el JWT (ya validado por el guard global). Lo usa `src/chat/controllers/chat.controller.ts` | El aficionado se identifica por el token; nunca por `fanId` del body |
| Aficionado por usuario | `Fan.userId` único (`src/fans/entities/fan.entity.ts`). `FansService` expone `findOne(id)` y `findActiveUserIds(userIds)`, pero **no** "buscar el `Fan` por `userId`" | Hace falta un método nuevo en `FansService`/`FanRepository` (archivo compartido) |
| Autorización | `RemotePermissionGuard` global (`APP_GUARD` en `app.module.ts`) consulta `POST {MS_SECURITY}/api/internal/security/permissions-validation` con `{ url, method }` (url canónica con `{param}`) | Cada ruta nueva necesita su permiso sembrado en ms_security |
| Permisos actuales en ms_security | `PermissionDataSeeder.java` (`Backend/ms_security/.../config/`): `SPORTS_ADMIN` tiene `GET/POST /bets`, `GET/PUT/DELETE /bets/{id}`, y `GET /api/users/{id}`. Los roles de hincha (`FAN_ROLE_NAMES`: `FAN`, `AFICIONADO`, `ROLE_FAN`, `ROLE_AFICIONADO`) solo tienen permisos de chat. El rol por defecto tiene `GET /teams`, `/players`, `/tournaments` (no `/matches`) | El hincha hoy recibe 403 en cualquier ruta de apuestas. Hay que sembrar permisos (ver Dependencias) |
| Notificaciones | `MatchNotificationsService` + `NotificationClient` (`POST {NOTIFICATIONS_SERVICE_URL}/send-email`) + `SecurityUserClient.findUserEmailById(userId, authHeader)` (llama `GET /api/users/{id}`, permiso solo de `SPORTS_ADMIN`). Los services llaman al notificador por puerto (`MATCH_NOTIFIER`) con `void`, no hay `@nestjs/event-emitter` en `package.json` | Al registrar: el correo del aficionado sale del token (`user.email`), sin llamar a ms_security. Al liquidar (token de admin): `findUserEmailById` funciona. Se agrega un puerto de notificación de apuestas siguiendo el mismo patrón |
| ePayco | Solo aparece en `docs/specs/HU-GE-04.md` (boletos), no implementado (no hay `ticket_sales_enabled` en `Match`) | GE-04 propone otro flag en `matches`; posible conflicto de migraciones si ambos tocan `matches` (P13) |
| Migraciones | Última: `src/migrations/20261208120000-CreateChatTables.ts` (convención `YYYYMMDDHHmmss-Nombre.ts`) | Nueva: `2026120912xxxx-AddBettingFields.ts` (nombre tentativo) |

## Dependencias

- **Historias o módulos previos:** `fans` (Fan con `userId`, `active`), `fan-payment-methods` y `payment-methods` (HU-GC-10), `matches` + `scoring-events` (estados, resultado y finalización, HU-GC-06/07), `authentication` (identificar al usuario), `authorization` (guard global), `notifications`.
- **ms_security (otro repositorio; registrar en `Backend/ms_security/pendientes/PENDIENTES.md`):** sembrar en `PermissionDataSeeder` (rutas exactas según lo que se apruebe en Endpoints):
  - Roles de hincha (`FAN_ROLE_NAMES`): `GET /match-odds`, `GET /matches/{matchId}/odds`, `POST /bets`, `GET /bets/mine`, `GET /bets/mine/{id}`, `PATCH /bets/{id}`, `PATCH /bets/{id}/cancel`, y `GET /fans/{fanId}/payment-methods` **o** una ruta "mis métodos de pago" (hoy el hincha no la tiene; ver P1).
  - `SPORTS_ADMIN`: `PUT /matches/{matchId}/odds`, `GET /matches/{matchId}/odds`, `PATCH /matches/{matchId}/odds/open`, `PATCH /matches/{matchId}/odds/close`, `GET /matches/{matchId}/bets`, `POST /matches/{matchId}/bets/settlement`, `GET /match-odds`. Conserva `GET /bets` y `GET /bets/{id}`; quitar `POST /bets`, `PUT /bets/{id}`, `DELETE /bets/{id}` si el grupo aprueba P1.
  - Si se aprueba P9: `PATCH /matches/{id}/cancel` para `SPORTS_ADMIN`.
- **Archivos compartidos que se tocarán (avisar al grupo):**
  - `src/fans/services/fans.service.ts` y `src/fans/repositories/fan.repository.ts` / `fan.typeorm.repository.ts`: método "buscar Fan por `userId`".
  - `src/scoring-events/services/match-results.service.ts`: llamar a la liquidación al finalizar el partido, **solo si** se aprueba la liquidación automática (P8). Se haría por un puerto (`BET_SETTLER`) para no acoplar `scoring-events` a `bets`.
  - `src/matches/*`: solo si se aprueba P9 (cancelar partido) o si las cuotas/flag van en `matches` en vez de tabla propia (P2/P3).
  - `src/notifications/*`: nuevo puerto y plantillas de correo de apuesta (registrada / liquidada).
  - `src/migrations/*`: una migración nueva.
  - `app.module.ts`: no se toca (`BetsModule` ya está registrado) salvo que se cree un módulo nuevo.
  - `.ai/skills/modelo-relacional`, `.ai/skills/reglas-dominio`, `AGENTS.md`: actualizar glosario (MatchOdds), reglas y el alcance (P0), en la rama de configuración de IA.

## Modelo

### Glosario propuesto (agregar a `modelo-relacional`)

| Historia | Entidad en código | Tabla |
|---|---|---|
| Apuesta (existente) | `Bet` | `bets` |
| Cuotas del partido (nueva, **propuesta P2/P3**) | `MatchOdds` | `match_odds` |
| Selección | `BetSelection` (enum) | columna `bets.selection` |
| Estado de la apuesta | `BetStatus` (enum) | columna `bets.status` |

### `Bet` (`bets`) – cambios

| Campo | Columna | Tipo / restricción | Criterio |
|---|---|---|---|
| id, fanId, matchId, fanPaymentMethodId | (existentes) | sin cambios; FK `RESTRICT` | C6, C7 |
| amount | `amount` | decimal(10,2), > 0 y dentro de los límites de P6 | C5, C9 |
| selection | `selection` | enum `BetSelection` NOT NULL. **Propuesta P5:** `HOME_WIN`, `DRAW`, `AWAY_WIN` | C5 |
| odds | `odds` | decimal(6,2) NOT NULL, > 1.00. Copiada de `MatchOdds` al apostar; **nunca se actualiza** | C5, C11, C24 |
| status | `status` | enum `BetStatus` NOT NULL DEFAULT `PENDING`. Valores: `PENDING` (registrada), `WON` (ganada), `LOST` (perdida), `VOID` (anulada), `CANCELLED` (cancelada por el aficionado, si P7 lo permite) | C12, C18–C20 |
| payoutAmount | `payout_amount` | decimal(12,2) NULL. `NULL` mientras no se liquide. WON = amount × odds; LOST = 0; VOID = amount | C21–C23, C26 |
| placedAt | `placed_at` | (existente) datetime(6) | C12 |
| updatedAt | `updated_at` | datetime(6), se actualiza al modificar (si P7 permite modificar) | C14 |
| cancelledAt | `cancelled_at` | datetime(6) NULL | C15 |
| settledAt | `settled_at` | datetime(6) NULL. No nulo ⇔ estado final `WON`/`LOST`/`VOID` | C25, C26 |

- Índice nuevo `(match_id, status)` para listar y liquidar por partido.
- `CHECK (odds > 1)` y `CHECK (amount > 0)` (MySQL 8 los aplica). Opcional `CHECK ((status IN ('WON','LOST','VOID')) = (settled_at IS NOT NULL))`.
- `payout_amount` es decimal(12,2) porque amount (10,2) × odds puede superar el rango de `amount`.
- Redondeo del pago: 2 decimales, mitad hacia arriba (**propuesta**, P6).

### `MatchOdds` (`match_odds`) – nueva, **propuesta** (P2/P3)

| Campo | Columna | Tipo / restricción |
|---|---|---|
| id | `id` | PK |
| matchId | `match_id` | int NOT NULL, **UNIQUE** (1:1 con Match), FK `FK_match_odds_match` `RESTRICT` |
| homeWinOdds | `home_win_odds` | decimal(6,2) NOT NULL, > 1.00 |
| drawOdds | `draw_odds` | decimal(6,2) NOT NULL, > 1.00 (o NULL si P5 excluye el empate en fase final) |
| awayWinOdds | `away_win_odds` | decimal(6,2) NOT NULL, > 1.00 |
| bettingOpen | `betting_open` | boolean NOT NULL DEFAULT false. "Apuestas habilitadas" |
| createdAt / updatedAt | `created_at` / `updated_at` | datetime(6) |

- Se guarda en tabla propia del módulo `bets` (no en `matches`) para no tocar la entidad de otro integrante ni chocar con el `ticket_sales_enabled` que propone HU-GE-04.
- Cambiar las cuotas de `MatchOdds` **no** afecta a las apuestas ya registradas: cada `Bet` guardó su `odds` (C11, C24).

### Migración (nueva)

`src/migrations/2026120912xxxx-AddBettingFields.ts` (nombre tentativo):
1. `CREATE TABLE match_odds` con FK e índice único.
2. `ALTER TABLE bets ADD selection, odds, status, payout_amount, updated_at, cancelled_at, settled_at` + índice `(match_id, status)` + CHECKs.
3. Filas existentes de `bets` (CRUD básico, sin selección ni cuota): **P11** decide qué hacer. `down()` revierte en orden inverso.

### Puertos nuevos (principio D)

- `BET_NOTIFIER` (en `notifications`): `notifyBetPlaced(payload)` y `notifyBetSettled(payload)`; implementado con `NotificationClient` y plantillas en español.
- `BET_SETTLER` (en `bets`, exportado): `settleMatch(matchId, authorizationHeader?)`. Solo si se aprueba P8 (automática), lo inyecta `MatchResultsService`.

## Endpoints

Todas las rutas exigen `Authorization: Bearer <token>` (guard global). Las rutas del aficionado usan además `@UseGuards(AuthenticatedUserGuard)` + `@CurrentUser()` y resuelven el `Fan` por `user.id` (`Fan.userId`). **Ninguna ruta del aficionado recibe `fanId`.**

### Administrador deportivo (`SPORTS_ADMIN`)

| Método | Ruta | Body | Éxito | Errores |
|---|---|---|---|---|
| PUT | `/matches/:matchId/odds` | `{ homeWinOdds, drawOdds, awayWinOdds }` (decimales > 1, máx. 2 decimales) | **201** si se crean, **200** si se reemplazan; `MatchOddsResponseDto` | 400 validación DTO / id no numérico · 404 partido · 409 `INVALID_STATE` partido no `SCHEDULED` o equipos sin asignar |
| PATCH | `/matches/:matchId/odds/open` | — | 200 `MatchOddsResponseDto` con `bettingOpen: true` | 404 partido o cuotas no definidas · 409 `INVALID_STATE` partido no `SCHEDULED` o ya pasó `scheduledAt` |
| PATCH | `/matches/:matchId/odds/close` | — | 200 con `bettingOpen: false` (idempotente) | 404 |
| GET | `/matches/:matchId/bets` | query `?status=` opcional | 200 `BetResponseDto[]` de ese partido (C13) | 400 · 404 partido |
| POST | `/matches/:matchId/bets/settlement` | — | 200 `{ matchId, settled, won, lost, voided, alreadySettled }` | 404 · 409 `INVALID_STATE` partido no `FINISHED` ni `CANCELLED`, o `FINISHED` sin marcador |
| GET | `/bets` | query `?matchId=&status=` | 200 lista (existente, se amplía la respuesta) | 400 |
| GET | `/bets/:id` | — | 200 `BetResponseDto` | 400 · 404 |

### Aficionado (roles `FAN` / `AFICIONADO`) y consulta común

| Método | Ruta | Body | Éxito | Errores |
|---|---|---|---|---|
| GET | `/match-odds` | query `?open=true` | 200 partidos disponibles para apostar (C3): `[{ matchId, homeTeam: { id, name }, awayTeam: { id, name }, scheduledAt, status, homeWinOdds, drawOdds, awayWinOdds, bettingOpen }]`. Con `open=true` solo los que cumplen R3 | 400 |
| GET | `/matches/:matchId/odds` | — | 200 `MatchOddsResponseDto` | 400 · 404 partido o sin cuotas |
| POST | `/bets` | `{ matchId, selection, amount, fanPaymentMethodId }` | **201** `BetResponseDto` (estado `PENDING`, `odds` copiada) | 400 validación DTO / `INVALID_OPERATION` monto fuera de límites · 403 `FORBIDDEN` el usuario no tiene perfil `Fan` · 404 partido / método de pago · 409 `INVALID_STATE` fan inactivo, método de otro aficionado o inactivo, partido no disponible o apuestas cerradas |
| GET | `/bets/mine` | query `?status=` opcional | 200 mis apuestas con estado y liquidación (C12, C27), más recientes primero | 403 sin perfil `Fan` |
| GET | `/bets/mine/:id` | — | 200 `BetResponseDto` | 400 · 404 si no existe **o no es mía** (no revela apuestas ajenas) |
| PATCH | `/bets/:id` | `{ amount?, fanPaymentMethodId? }` (**propuesta P7**: la selección y el partido no se cambian) | 200 `BetResponseDto` | 400 · 404 (no existe o no es mía) · 409 `INVALID_STATE` partido iniciado/apuestas cerradas/apuesta no `PENDING`, método ajeno o inactivo |
| PATCH | `/bets/:id/cancel` | — | 200 `BetResponseDto` con `status: CANCELLED` | 404 · 409 `INVALID_STATE` según reglas de P7 |

**Se eliminan** del contrato actual (propuesta P1): `PUT /bets/:id` (reemplazo total) y `DELETE /bets/:id` (una apuesta no se borra; se cancela o se anula). `POST /bets` cambia de contrato (sin `fanId`).

**`BetResponseDto`:** `{ id, fanId, match: { id, homeTeamName, awayTeamName, scheduledAt, status }, fanPaymentMethod: { id, alias, type }, selection, odds, amount, potentialPayout, status, payoutAmount, placedAt, updatedAt, cancelledAt, settledAt }`. `potentialPayout = amount × odds` (informativo mientras está `PENDING`). Fechas ISO 8601. Nunca se devuelve `reference` del método de pago.

**`MatchOddsResponseDto`:** `{ matchId, homeWinOdds, drawOdds, awayWinOdds, bettingOpen, updatedAt }`.

## Reglas de negocio

| # | Regla | Criterio | Error si se incumple |
|---|---|---|---|
| R1 | El usuario del token debe tener un perfil `Fan` (`Fan.userId = user.id`) y estar activo | C1 | 403 `FORBIDDEN` "Debe tener un perfil de aficionado para apostar" · 409 `INVALID_STATE` "El aficionado X está inactivo" |
| R2 | El partido debe existir | C2, C4 | 404 `NOT_FOUND` |
| R3 | **Partido disponible para apostar** (propuesta P3/P4): existe `MatchOdds` con `bettingOpen = true`, el partido está `SCHEDULED`, tiene ambos equipos asignados y `now < scheduledAt` | C2, C3, C10 | 409 `INVALID_STATE` "Las apuestas para el partido X están cerradas" / "El partido X ya inició" |
| R4 | La selección debe ser un valor del enum `BetSelection` (P5) | C5 | 400 (validación DTO) |
| R5 | La cuota se toma del servidor (`MatchOdds` según la selección), nunca del body, y se copia en `Bet.odds` | C5, C11 | — |
| R6 | `Bet.odds`, `selection`, `matchId` y `fanId` no se modifican después de crear la apuesta | C6, C11, C24 | — (no hay endpoint que lo permita) |
| R7 | El método de pago debe existir, pertenecer al aficionado del token (`fanPaymentMethod.fanId === fan.id`) y estar `active` | C7, C8 | 404 `NOT_FOUND` · 409 `INVALID_STATE` "El método de pago no pertenece al aficionado" / "El método de pago está inactivo" |
| R8 | El valor apostado es numérico, máx. 2 decimales, > 0 y dentro de [mínimo, máximo] (P6) | C9 | 400 (DTO) · 400 `INVALID_OPERATION` "El valor de la apuesta debe estar entre X y Y" |
| R9 | Una apuesta solo se modifica si está `PENDING`, es del aficionado y el partido sigue cumpliendo R3 | C14 | 409 `INVALID_STATE` "La apuesta no se puede modificar porque el partido ya inició" |
| R10 | Cancelación por el aficionado: solo `PENDING`, propia, y con el partido cumpliendo R3 (propuesta P7). Pasa a `CANCELLED`, `cancelledAt = now`, sin liquidación | C15 | 409 `INVALID_STATE` "La apuesta ya no se puede cancelar" |
| R11 | Solo se liquidan apuestas `PENDING` de un partido `FINISHED` con `homeScore` y `awayScore` no nulos, o de un partido `CANCELLED` | C16, C20 | 409 `INVALID_STATE` "El partido X no tiene resultado oficial" |
| R12 | Resultado oficial: `homeScore > awayScore` → `HOME_WIN`; `<` → `AWAY_WIN`; `=` → `DRAW` | C17 | — |
| R13 | Selección = resultado → `WON`, `payoutAmount = round(amount × odds, 2)` con la `odds` guardada | C18, C21, C24 | — |
| R14 | Selección ≠ resultado → `LOST`, `payoutAmount = 0` | C19, C22 | — |
| R15 | Partido `CANCELLED` (o condición de anulación de P10) → `VOID`, `payoutAmount = amount` | C20, C23 | — |
| R16 | Cada apuesta se liquida una sola vez: solo se procesan las `PENDING` y la actualización es condicional (`WHERE id = ? AND status = 'PENDING'`), así dos liquidaciones simultáneas no duplican | C25 | — (las ya liquidadas se cuentan en `alreadySettled`) |
| R17 | Al liquidar se guardan `status`, `payoutAmount` y `settledAt` | C26 | — |
| R18 | El aficionado solo ve sus apuestas; una ajena responde 404 | C12, C27 | 404 `NOT_FOUND` |
| R19 | Al registrar una apuesta se envía un correo al aficionado (correo del token); al liquidarla, un correo con estado y valor (correo vía `SecurityUserClient`). Un fallo del correo **no** revierte ni falla la operación; se registra en el log | C28 | — |
| R20 | Las cuotas (`MatchOdds`) solo se crean/cambian mientras el partido está `SCHEDULED`; cambiarlas no altera apuestas existentes | C11 | 409 `INVALID_STATE` |
| R21 | Un partido con apuestas sigue sin poder eliminarse (regla existente en `MatchDependenciesAdapter`) | — | 409 (existente) |

## Trazabilidad de criterios

| Criterio | Cómo se cumple |
|---|---|
| C1 Aficionado registrado | R1 (perfil `Fan` del token) |
| C2 Partido registrado y habilitado | R2, R3 (`MatchOdds.bettingOpen`), `PATCH /matches/:matchId/odds/open` |
| C3 Consultar partidos disponibles | `GET /match-odds?open=true` |
| C4 Seleccionar el partido | `matchId` en `POST /bets`, R2 |
| C5 Registrar selección, valor y cuota | `POST /bets` (`selection`, `amount`), R4, R5 |
| C6 Asociada con aficionado y partido | `fanId` del token + `matchId`; R6 |
| C7 Usar uno de sus métodos de pago | `fanPaymentMethodId` en `POST /bets`, R7 |
| C8 No usar método de otro aficionado | R7 |
| C9 Valor válido | R8 (límites en P6) |
| C10 Sin apuestas con partido iniciado o cerradas | R3 |
| C11 Cuota fija al apostar | R5, R6, R20 |
| C12 Consultar mis apuestas y estado | `GET /bets/mine`, `GET /bets/mine/:id`, R18 |
| C13 Admin consulta apuestas de un partido | `GET /matches/:matchId/bets` |
| C14 No modificar con partido iniciado | R9 (`PATCH /bets/:id`) |
| C15 Cancelación según reglas | R10 (`PATCH /bets/:id/cancel`), reglas en P7 |
| C16 Liquidar solo con partido finalizado y resultado | R11 |
| C17 Comparar selección con resultado oficial | R12; disparo en P8 (automático al finalizar y/o `POST /matches/:matchId/bets/settlement`) |
| C18 Ganada | R13 |
| C19 Perdida | R14 |
| C20 Anulada si se cancela el partido o se invalida | R15; **depende de P9** (no existe forma de cancelar un partido) y **P10** (otras condiciones) |
| C21 Pago = valor × cuota | R13 |
| C22 Perdida paga cero | R14 |
| C23 Anulada devuelve lo apostado | R15 |
| C24 Usa la cuota registrada | R13 (`Bet.odds`), R6 |
| C25 No liquidar dos veces | R16 |
| C26 Guardar estado final y valor | R17 (`status`, `payoutAmount`, `settledAt`) |
| C27 Consultar resultado y liquidación | `GET /bets/mine` (campos `status`, `payoutAmount`, `settledAt`) |
| C28 Notificar al registrar y al liquidar | R19 (`BET_NOTIFIER`) |

Criterios sin forma completa de cumplirse hoy: **C20** (falta cancelar partidos, P9) y **C9 / C15** (faltan las "condiciones / reglas establecidas", P6 y P7).

## Casos límite

- Hincha sin perfil `Fan` (solo usuario de ms_security) → 403 en todas las rutas del aficionado.
- `fanPaymentMethodId` de otro aficionado → 409 (R7); inexistente → 404.
- Método de pago desactivado después de apostar: la apuesta sigue válida y se liquida; solo se impide usarlo en apuestas nuevas o al modificar.
- El admin cambia las cuotas después de varias apuestas: las apuestas conservan su `odds` (R5, R20).
- El admin cierra las apuestas y vuelve a abrirlas antes del inicio: permitido mientras el partido esté `SCHEDULED` y `now < scheduledAt`.
- `scheduledAt` ya pasó pero nadie ejecutó `/start`: no se aceptan apuestas (R3 con `now < scheduledAt`, si se aprueba P4).
- El admin cambia `scheduledAt` con `PATCH /matches/:id` (solo posible en `SCHEDULED`): las apuestas siguen `PENDING`; ¿anularlas? → P10.
- Finalizar un partido sin apuestas: la liquidación responde con todos los contadores en 0.
- Liquidar dos veces (doble clic o automática + manual): la segunda devuelve `alreadySettled = N`, sin cambiar valores (R16).
- Empate en fase final (`reglas-dominio` [PENDIENTE] sobre penales): con R12, un empate en el marcador liquida `DRAW` como ganadora → P5.
- Corrección del marcador después de liquidar: hoy `updateResult` rechaza partidos `FINISHED`, así que no ocurre; si en el futuro se permite, la liquidación no se repite (R16).
- `amount × odds` con decimales: se redondea a 2 decimales (P6).
- ms_notificaciones caído: la apuesta se registra/liquida igual y el fallo queda en el log (R19).
- ms_security no devuelve el correo al liquidar (usuario sin correo o 403): se omite el correo de ese aficionado y se registra en el log.
- Apuesta `CANCELLED`: no se liquida ni recibe correo de liquidación; ¿sigue recibiendo correos de anotación/fin de partido? → P12.

## Frontend

- **¿Tiene pantalla?** Sí (Apuesta no está en la lista de entidades solo backend). Se hace en el repositorio del frontend con su `AGENTS.md`.
- Aficionado: página "Apostar" (`GET /match-odds?open=true` → elegir partido, selección, valor, método de pago de `GET /fans/:fanId/payment-methods` o la ruta que defina P1 → `POST /bets`) y "Mis apuestas" (`GET /bets/mine`, cancelar/modificar si P7 lo permite, ver liquidación).
- Administrador deportivo: en el detalle del partido, gestionar cuotas (`PUT /matches/:matchId/odds`, abrir/cerrar), ver apuestas del partido (`GET /matches/:matchId/bets`) y, si P8 lo define, botón "Liquidar".

## Preguntas abiertas

Cada pregunta trae opciones y una **recomendación (propuesta del analista, no decisión)**.

- **P0. Alcance.** `AGENTS.md` y `docs/historias-usuario.md` dicen que GC-09 a GC-11 están fuera de alcance y que `Bet` es "versión mínima". GC-10 ya dejó un [PENDIENTE] similar ("entrega 3 incluye GC-08 a GC-11").
  *Recomendación:* confirmar que GC-11 entra en esta entrega y actualizar `AGENTS.md` / `historias-usuario.md` (copiar el texto del Anexo 3) en la rama de configuración de IA.

- **P1. Qué hacer con el CRUD básico actual de `/bets`.** Hoy `POST /bets` recibe `fanId` y `PUT /bets/:id` reemplaza todo. (a) Mantenerlo para el admin y agregar rutas nuevas del aficionado; (b) reemplazarlo: `POST /bets` toma el aficionado del token, se quitan `PUT` y `DELETE`, el admin solo consulta.
  *Recomendación:* (b). Dejar al admin crear apuestas a nombre de otros contradice C8, y `PUT`/`DELETE` contradicen C11/C14/C25. Para que el hincha elija su método de pago necesita permiso a `GET /fans/{fanId}/payment-methods` (sin verificar que sea el suyo) o una ruta nueva "mis métodos de pago" (`GET /fan-payment-methods/mine`), que es de GC-10: coordinar con la compañera; se recomienda la ruta "mine".

- **P2. De dónde sale la cuota.** (a) La define el administrador por partido y por selección; (b) cuota fija global (por ejemplo, en variable de entorno); (c) calculada automáticamente (por historial o por volumen apostado); (d) la envía el frontend.
  *Recomendación:* (a) con la tabla `MatchOdds`. (d) se descarta: el cliente podría inventar la cuota. (c) es una regla que nadie definió.

- **P3. Qué es "habilitado para recibir apuestas" y "apuestas cerradas".** (a) Bandera `bettingOpen` que el admin abre/cierra; (b) habilitado automáticamente si el partido está `SCHEDULED` y tiene cuotas; (c) ambas: bandera + cierre automático al iniciar.
  *Recomendación:* (c): el admin abre explícitamente (`/odds/open`, exige cuotas), puede cerrar antes (`/odds/close`), y el sistema las considera cerradas al iniciar el partido (P4) aunque la bandera siga en `true`. ¿Guardar la bandera en `match_odds` (recomendado, módulo propio) o en `matches` (como hace GE-04 con `ticket_sales_enabled`)?

- **P4. Qué es "el partido haya iniciado".** (a) `status !== SCHEDULED`; (b) `now >= scheduledAt`; (c) cualquiera de las dos.
  *Recomendación:* (c). `startMatch` no guarda hora real y el admin puede olvidar iniciar el partido; con solo (a) se podría apostar con el partido en juego.

- **P5. Tipos de selección.** (a) 1X2: `HOME_WIN`, `DRAW`, `AWAY_WIN`; (b) además marcador exacto, más/menos goles, etc.; (c) solo ganador (sin empate).
  *Recomendación:* (a), porque es lo único que se puede comparar con el resultado oficial actual (`homeScore`/`awayScore`). Duda derivada: en fase final (`KNOCKOUT`) un empate no tiene regla de desempate (`reglas-dominio` [PENDIENTE]); se recomienda que `DRAW` se evalúe solo por el marcador registrado, y permitir que el admin deje `drawOdds` vacío en partidos de fase final (si es vacío, no se acepta `DRAW`).

- **P6. Condiciones del valor apostado.** Mínimo, máximo, decimales, moneda; ¿límite por aficionado o por partido? ¿redondeo del pago?
  *Recomendación:* mínimo > 0 (hoy el DTO acepta 0, se corrige), máximo 2 decimales, y límites `BET_MIN_AMOUNT` / `BET_MAX_AMOUNT` en variables de entorno (valores a decidir por el grupo, por ejemplo 1.000 y 1.000.000 COP). Sin límite por aficionado. Pago redondeado a 2 decimales, mitad hacia arriba.

- **P7. Modificación y cancelación.** C14 solo prohíbe modificar después del inicio; C15 remite a "reglas establecidas" que no existen. Opciones: (a) no permitir modificar nada, solo cancelar antes del inicio; (b) permitir cambiar `amount` y `fanPaymentMethodId` antes del inicio, no la selección; (c) permitir cambiar también la selección (tomaría la cuota vigente, chocando con C11).
  *Recomendación:* (b) para modificar; cancelar solo si está `PENDING` y el partido cumple R3 (antes del inicio y con apuestas abiertas). La cancelación no tiene "valor devuelto" porque no hay cobro real (ver P13); si el grupo quiere, `payoutAmount = amount` en `CANCELLED`. ¿El admin puede cancelar apuestas? Se recomienda que no (para eso está la anulación).

- **P8. Liquidación automática o manual.** (a) Automática al ejecutar `PATCH /matches/:id/finish` (toca `match-results.service.ts`, de otro integrante); (b) manual con `POST /matches/:matchId/bets/settlement` del admin; (c) ambas: automática y endpoint manual para reintentar o para partidos cancelados.
  *Recomendación:* (c). C17 dice "al finalizar el partido, el sistema debe comparar", lo que sugiere automático; el endpoint manual cubre fallos y la anulación por cancelación. La llamada automática va por el puerto `BET_SETTLER` y, si falla, no debe revertir la finalización del partido (se registra en el log y se reintenta con el endpoint).

- **P9. Cancelación de partidos.** `MatchStatus.CANCELLED` existe pero ningún endpoint lo asigna, así que C20 no se puede cumplir. (a) Agregar `PATCH /matches/:id/cancel` en el módulo `matches` (dueño: otro integrante) que, al cancelar, anule las apuestas; (b) implementarlo dentro de esta historia con aviso al grupo; (c) dejar C20 sin cumplir.
  *Recomendación:* (a) o (b) según quién sea dueño de `matches`; solo desde `SCHEDULED` o `IN_PROGRESS`. Al cancelar se liquidan como `VOID` todas las `PENDING` (automático, mismo puerto que P8).

- **P10. "Condición que invalide la apuesta".** La historia no la define. Candidatos: cambio de `scheduledAt` después de apostar, cambio de equipos, partido que se finaliza sin marcador, aficionado desactivado.
  *Recomendación:* en esta versión solo el partido `CANCELLED` anula. Cualquier otra condición queda fuera hasta que el grupo la defina. (Nota: `PATCH /matches/:id` permite cambiar equipos de un partido `SCHEDULED`; se recomienda que `matches` rechace cambiar equipos si el partido tiene apuestas, o que esas apuestas se anulen: decidir.)

- **P11. Filas existentes en `bets`.** El CRUD básico pudo crear apuestas sin selección ni cuota. (a) Migrar como `VOID` con `odds = 1.00`, `selection` arbitraria y `payoutAmount = amount`; (b) borrarlas en la migración; (c) exigir que la tabla esté vacía y fallar si no.
  *Recomendación:* (a) con `selection = 'HOME_WIN'` solo para cumplir el NOT NULL y `settled_at = placed_at`, documentado en la migración; o (b) si el grupo confirma que solo hay datos de prueba.

- **P12. Destinatarios y formato de las notificaciones.** (a) ¿Las apuestas `CANCELLED` deben seguir contando para los correos de anotación y fin de partido de GC-07? (b) ¿Un correo por apuesta liquidada o uno por aficionado con todas sus apuestas del partido?
  *Recomendación:* (a) no cuentan (requiere filtrar `status <> 'CANCELLED'` en `match-notification-recipients.typeorm.provider.ts`, archivo compartido); (b) un correo por aficionado y partido con el detalle de cada apuesta, para no saturar el buzón.

- **P13. Pago real (ePayco) o solo registro del método.** C7 solo pide "seleccionar uno de sus métodos de pago". GE-04 sí exige ePayco para boletos. (a) Solo registrar el método (sin cobro ni desembolso); (b) cobrar la apuesta con ePayco y estado de pago (como GE-04); (c) además pagar premios (no existe forma con ePayco en pruebas).
  *Recomendación:* (a). Ningún criterio de GC-11 menciona pasarela; `payoutAmount` queda como valor "a pagar / devuelto" registrado, no como transferencia. Si el grupo elige (b), la apuesta necesitaría un estado de pago previo a `PENDING` y reutilizar la integración de GE-04 (aún no implementada). Coordinar también que GE-04 y GC-11 no agreguen columnas a `matches` en migraciones que choquen.
