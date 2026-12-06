# HU-GE-03 – Gestionar localidades de un escenario

## Historia
**Historia de usuario:** Como administrador deportivo, quiero gestionar las localidades disponibles dentro de cada escenario deportivo, para organizar las diferentes zonas destinadas a la asistencia del público.

**Criterios de aceptación:**
- El escenario debe estar previamente registrado en el sistema.
- El sistema debe permitir registrar una o varias localidades para un escenario (norte, sur, VIP, etc).
- Cada localidad debe quedar asociada con el escenario correspondiente.
- El sistema debe permitir consultar las localidades disponibles en un escenario.
- Se debe poder consultar la información detallada de cada localidad.
- Se debe permitir actualizar la información de una localidad.
- Se debe permitir eliminar o desactivar una localidad cuando las reglas del sistema lo permitan.
- Antes de eliminar una localidad, se debe validar si tiene boletos u otra información asociada.
- La eliminación de una localidad no debe eliminar el escenario al que pertenece.
- El sistema debe impedir el registro de localidades duplicadas dentro del mismo escenario cuando correspondan al mismo espacio.
- Los cambios realizados deben quedar almacenados correctamente.

## Dependencias
- Módulos previos: `venues` (existe), `seating-zones` CRUD base (existe), `tickets` (existe y referencia `seating_zone`).
- Estado actual del código (revisado): `SeatingZone` tiene `venueId`, `name`, `capacity`, `price` y UNIQUE (`venueId`,`name`); `TicketsService` ya valida capacidad y pertenencia de localidad al escenario del partido. No existe `active` ni endpoint por venue.
- Archivos compartidos a tocar al implementar (avisar al grupo): `src/migrations/*`, `src/seating-zones/*` (entity, dto, mapper, service, controller, repository, module), posible `src/venues/*` para endpoint anidado. `tickets` solo referencia/validación.

## Modelo
- `SeatingZone` (`seating_zones`, existente): id, venueId, name, capacity (nullable), price.
  - **Cambio propuesto (migración):** agregar `active` BOOLEAN NOT NULL DEFAULT true.
- Restricciones existentes a mantener:
  - UNIQUE `UQ_seating_zones_venue_name` (`venueId`, `name`).
  - FK `FK_seating_zones_venue` a `venues.id` ON DELETE/UPDATE RESTRICT.
- “Mismo espacio” se interpreta como mismo nombre dentro del mismo escenario (confirmado; ya cubierto por UNIQUE).

## Endpoints
| Método | Ruta | Body/Query | Éxito | Errores |
|---|---|---|---|---|
| POST | `/seating-zones` | `{ venueId, name, capacity?, price, active? }` | 201 `SeatingZoneResponseDto` | 400 validación, 404 venue no existe, 409 ALREADY_EXISTS nombre duplicado en escenario |
| GET | `/seating-zones` | `?venueId=<id>&active=true&all=true` | 200 lista (por defecto activas) | 400 query inválida |
| GET | `/venues/:venueId/seating-zones` | `?active=true&all=true` | 200 lista del escenario | 400, 404 venue |
| GET | `/seating-zones/:id` | - | 200 dto | 400, 404 |
| PUT | `/seating-zones/:id` | `{ venueId, name, capacity?, price, active? }` | 200 dto | 400, 404, 409 ALREADY_EXISTS / INVALID_STATE |
| PATCH | `/seating-zones/:id/deactivate` | - | 200 dto (`active=false`) | 400, 404 |
| DELETE | `/seating-zones/:id` | - | 204 | 400, 404, 409 INVALID_STATE si tiene boletos u otra información asociada |

Notas: CRUD base existe; se agregan filtro por escenario, endpoint anidado por venue y desactivación.

## Reglas de negocio
| # | Regla | Criterio de origen | Error si se incumple |
|---|---|---|---|
| R1 | `venueId` debe existir. | Escenario previamente registrado | 404 NOT_FOUND |
| R2 | La localidad queda asociada a un único escenario (`venueId`). | Cada localidad asociada con el escenario correspondiente | 400/404 |
| R3 | `name` obligatorio, trim, no vacío, único dentro del mismo escenario (mismo espacio). | Impedir duplicadas del mismo espacio dentro del escenario | 400 validación; 409 ALREADY_EXISTS |
| R4 | `capacity` (si se envía) entero >= 0; `price` número >= 0 con máximo 2 decimales. | Datos válidos de localidad | 400 validación |
| R5 | Antes de eliminar, validar si tiene boletos u otra información asociada; si existe, no eliminar y dar mensaje claro. | Antes de eliminar validar si tiene boletos u otra información asociada | 409 INVALID_STATE |
| R6 | Desactivar marca `active=false`; no se elimina el registro. Localidades inactivas no deben usarse para nuevas ventas (GE-04). | Eliminar o desactivar cuando reglas lo permitan | 200/409 según caso |
| R7 | Eliminar una localidad no elimina el escenario. | La eliminación de una localidad no debe eliminar el escenario | por diseño (solo DELETE seating-zone) |
| R8 | Consultas por defecto devuelven localidades activas; `all=true`/`active=false` permite ver otras. | Consultar localidades disponibles | 200 |

## Trazabilidad de criterios
| Criterio de aceptación (textual) | Cómo se cumple (endpoint / regla) |
|---|---|
| El escenario debe estar previamente registrado en el sistema. | R1 (404 si venue no existe). |
| El sistema debe permitir registrar una o varias localidades para un escenario (norte, sur, VIP, etc). | POST `/seating-zones` (R2,R3,R4). |
| Cada localidad debe quedar asociada con el escenario correspondiente. | Campo `venueId` + FK + respuesta DTO. |
| El sistema debe permitir consultar las localidades disponibles en un escenario. | GET `/venues/:venueId/seating-zones` y GET `/seating-zones?venueId=` (R8). |
| Se debe poder consultar la información detallada de cada localidad. | GET `/seating-zones/:id`. |
| Se debe permitir actualizar la información de una localidad. | PUT `/seating-zones/:id`. |
| Se debe permitir eliminar o desactivar una localidad cuando las reglas del sistema lo permitan. | DELETE `/seating-zones/:id`, PATCH `/seating-zones/:id/deactivate` (R5,R6). |
| Antes de eliminar una localidad, se debe validar si tiene boletos u otra información asociada. | R5 (verificación explícita en service + FK RESTRICT). |
| La eliminación de una localidad no debe eliminar el escenario al que pertenece. | R7. |
| El sistema debe impedir el registro de localidades duplicadas dentro del mismo escenario cuando correspondan al mismo espacio. | R3 + UNIQUE (`venueId`,`name`). |
| Los cambios realizados deben quedar almacenados correctamente. | Persistencia + DTO + pruebas/colección. |

## Casos límite
- Venue inexistente.
- Nombre duplicado en mismo venue (incluye variaciones de espacios; trim).
- Mismo nombre en venue diferente (permitido).
- Eliminar localidad con tickets (409).
- Desactivar localidad con tickets históricos (permitido).
- `capacity` null (sin límite) vs 0.
- `price` negativo o con más de 2 decimales (400).
- Actualizar cambiando `venueId` (validar existencia y unicidad en nuevo venue).

## Frontend
- Sin pantalla (solo backend/Postman) según alcance Integrante B.

## Preguntas abiertas
- [PENDIENTE] ¿Agregar también `PATCH /seating-zones/:id/activate` por simetría? (no exigido por criterio).
- [PENDIENTE] Confirmar que localidad inactiva bloquea nuevas compras en GE-04 (propuesta: sí, 409).
- [PENDIENTE] ¿Restringir cambio de `venueId` cuando ya existan boletos? (propuesta: no permitir si rompe consistencia histórica).
