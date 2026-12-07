# HU-GE-02 – Asignar escenarios a torneos

## Historia

**Historia de usuario:** Como administrador deportivo, quiero asignar uno o varios escenarios deportivos a un torneo, para definir los lugares disponibles para el desarrollo de los partidos de la competencia.

**Criterios de aceptación:**
- El torneo debe estar previamente registrado en el sistema.
- El escenario debe estar previamente registrado y disponible para su utilización.
- El sistema debe permitir asignar uno o varios escenarios a un torneo.
- Un mismo escenario debe poder ser utilizado en diferentes torneos.
- Un torneo debe poder utilizar diferentes escenarios.
- No se debe permitir registrar dos veces la misma asociación entre un torneo y un escenario.
- El sistema debe permitir consultar los escenarios asignados a un torneo.
- El sistema debe permitir consultar los torneos en los que se encuentra asignado un escenario.
- Se debe permitir retirar un escenario de un torneo cuando las condiciones de la competencia lo permitan.
- Retirar la asociación no debe eliminar el escenario ni el torneo del sistema.
- Si el escenario ya se encuentra asociado con partidos programados del torneo, el sistema debe validar si puede retirarse.
- El sistema debe informar al usuario cuando la asignación o el retiro de un escenario se haya realizado correctamente.

## Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/tournament-venues` | Asigna escenario (`{ tournamentId, venueId }`) validando torneo activo, escenario activo y no duplicado |
| `POST` | `/tournaments/:tournamentId/venues/:venueId` | Alias REST para asignar escenario a torneo |
| `GET` | `/tournament-venues` | Lista asignaciones (filtros opcionales `?tournamentId=`, `?venueId=`) |
| `GET` | `/tournament-venues/:id` | Detalle de una asignación |
| `GET` | `/tournaments/:tournamentId/venues` | Consulta los escenarios asignados a un torneo |
| `GET` | `/venues/:venueId/tournaments` | Consulta los torneos en los que está asignado un escenario |
| `PUT` | `/tournament-venues/:id` | Actualiza una asignación validando torneo, escenario y no duplicado |
| `DELETE` | `/tournament-venues/:id` | Retira asignación (bloquea `409` si existen partidos del torneo usando ese escenario) |
| `DELETE` | `/tournaments/:tournamentId/venues/:venueId` | Alias REST para retirar escenario de un torneo |

## Frontend

- **¿Tiene pantalla?** **Sí (Interfaz Requerida – I.R)**.
