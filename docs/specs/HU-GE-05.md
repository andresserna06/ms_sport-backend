# HU-GE-05 – Gestionar equipos de interés de los aficionados

## Historia

**Historia de usuario:** Como aficionado, quiero asociarme con uno o varios equipos de mi interés, para identificar los equipos que sigo dentro de la plataforma.

**Criterios de aceptación:**
- El aficionado debe estar previamente registrado en el sistema.
- El equipo debe estar previamente registrado en el sistema.
- El sistema debe permitir al aficionado consultar los equipos disponibles.
- El aficionado debe poder asociarse con uno o varios equipos.
- Un equipo puede estar asociado con varios aficionados.
- No se debe permitir registrar más de una vez la misma asociación entre un aficionado y un equipo.
- El sistema debe permitir consultar los equipos asociados con un aficionado.
- El sistema debe permitir consultar los aficionados asociados con un equipo cuando el administrador deportivo lo requiera.
- El aficionado debe poder retirar su asociación con un equipo.
- Retirar la asociación no debe eliminar al aficionado ni al equipo del sistema.
- Los cambios realizados deben quedar almacenados correctamente.

## Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/fan-teams` | Asocia un aficionado con un equipo (`{ fanId, teamId }`) validando ambos activos y sin duplicado |
| `POST` | `/fans/:fanId/teams/:teamId` | Alias REST para seguir un equipo |
| `GET` | `/fan-teams` | Lista asociaciones (filtros opcionales `?fanId=`, `?teamId=`) |
| `GET` | `/fan-teams/:id` | Detalle de una asociación |
| `GET` | `/fans/:fanId/teams` | Consulta los equipos seguidos por un aficionado |
| `GET` | `/teams/:teamId/fans` | Consulta los aficionados que siguen a un equipo |
| `PUT` | `/fan-teams/:id` | Actualiza asociación validando aficionado, equipo y no duplicado |
| `DELETE` | `/fan-teams/:id` | Retira la asociación sin eliminar al aficionado ni al equipo |
| `DELETE` | `/fans/:fanId/teams/:teamId` | Alias REST para dejar de seguir un equipo |

## Frontend

- **¿Tiene pantalla?** **Sí (Interfaz Requerida – I.R)**.
