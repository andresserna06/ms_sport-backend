# HU-GE-01 – Gestionar escenarios deportivos

## Historia

**Historia de usuario:** Como administrador deportivo, quiero gestionar los escenarios deportivos disponibles en la plataforma, para mantener actualizada la información de los lugares donde pueden desarrollarse los diferentes partidos.

**Criterios de aceptación:**
- El sistema debe permitir registrar un escenario deportivo con su información requerida.
- Los campos obligatorios deben ser validados antes de guardar la información.
- El sistema debe permitir consultar los escenarios registrados.
- Se debe poder consultar la información detallada de un escenario.
- Se debe permitir actualizar la información de un escenario existente.
- Se debe permitir eliminar o desactivar un escenario cuando las reglas del sistema lo permitan.
- Antes de eliminar un escenario, el sistema debe validar si tiene torneos, partidos, localidades u otra información asociada.
- Si existen relaciones que impidan la eliminación, el sistema debe informar al usuario.
- El sistema debe permitir identificar la ubicación y demás información necesaria para reconocer cada escenario.
- Los cambios realizados deben quedar almacenados correctamente.
- Existen escenarios que contienen internamente otros escenarios (autorrelación 1:N, por ejemplo, un coliseo múltiple dividido en cancha de tenis, baloncesto y futsal).

## Modelo

Entidad `Venue` (tabla `venues`):
- `id`: entero autoincremental, PK.
- `name`: `VARCHAR(120)`, obligatorio (no solo espacios).
- `city`: `VARCHAR(100)`, obligatorio (no solo espacios).
- `address`: `VARCHAR(200)`, opcional (ubicación física).
- `capacity`: entero `>= 0`, opcional.
- `active`: `BOOLEAN`, por defecto `true`.
- `parentVenueId` (`parent_venue_id`): entero nullable, FK → `venues.id` (`ON DELETE RESTRICT`).

## Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/venues` | Registra escenario validando campos obligatorios, escenario padre activo y unicidad por ciudad y padre |
| `GET` | `/venues` | Lista escenarios (`active=true` por defecto; soporta `?all=true`, `?active=`, `?city=`, `?name=`, `?parentVenueId=`) |
| `GET` | `/venues/:id` | Detalle del escenario con ubicación, escenario padre (`parentVenue`) y conteo de sub-escenarios (`subVenuesCount`) |
| `GET` | `/venues/:id/subvenues` | Lista sub-escenarios contenidos dentro del escenario `:id` (`?active=`, `?all=`) |
| `PUT` | `/venues/:id` | Actualiza escenario validando jerarquía (sin ciclos ni autoparentesco) |
| `PATCH` | `/venues/:id/deactivate` | Desactiva escenario (bloquea `409` si tiene sub-escenarios activos) |
| `PATCH` | `/venues/:id/activate` | Activa escenario (bloquea `409` si su escenario padre está inactivo) |
| `DELETE` | `/venues/:id` | Elimina escenario solo si no tiene sub-escenarios, torneos, partidos ni localidades (`409` informando relaciones) |

## Frontend

- **¿Tiene pantalla?** **Sí (Interfaz Requerida – I.R)**.
