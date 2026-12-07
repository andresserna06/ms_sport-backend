# Especificación Funcional — HU-GC-09: Realizar seguimiento deportivo del partido

## 1. Resumen
Implementación del seguimiento espacial en tiempo real para partidos en `ms_sports`, conectando la simulación de coordenadas desde Python con el backend (persistencia en MySQL y validación de reglas de dominio) y emisión por WebSocket (`Socket.IO`) hacia el frontend.

## 2. Reglas de negocio y alcance
- **Partido previo y activo en juego:** Toda posición registrada debe asociarse a un partido existente (`matchId`) en estado `IN_PROGRESS`.
- **Identificación de entidad:** Cada registro en `spatial_positions` pertenece a un **jugador** (`targetType = 'PLAYER'`, `playerId` no nulo) o a la **pelota** (`targetType = 'BALL'`, `ballId` no nulo) de manera independiente.
- **Integridad de participantes y pelota:**
  - Si la posición corresponde a una pelota, `ballId` debe pertenecer al partido (`ball.matchId === matchId`).
  - Si la posición corresponde a un jugador, el jugador debe pertenecer a alguno de los equipos del partido (`homeTeamId` o `awayTeamId`) mediante contrato activo.
- **Pizarra del partido (`GET /matches/:matchId/board`):**
  - Expone la información del partido, deporte (vía fase/torneo), equipos participantes, pelota asignada al partido, jugadores participantes de ambos equipos y su última posición conocida.
- **Tiempo real por WebSocket (namespace `/tracking`):**
  - El frontend se une a la sala `match:<matchId>` mediante el evento `match:join` y recibe el estado inicial `match:state`.
  - Cada posición registrada (ya sea por REST o por el evento socket `position:send` / `positions:batch`) se guarda en MySQL y se emite en tiempo real (`position:updated` / `positions:updated`) a todos los clientes en la sala `match:<matchId>`.
- **Conservación de datos:** Detener el seguimiento o cerrar la pizarra no elimina el partido, los jugadores ni la pelota.

## 3. Endpoints REST
- `GET /matches/:matchId/board`: datos completos de la pizarra del partido.
- `GET /matches/:matchId/positions`: historial o últimas posiciones del partido (`?playerId=&ballId=&latest=true`).
- `POST /matches/:matchId/positions`: registra una posición o un lote (`positions: [...]`), persiste en BD y emite por WebSocket.
- `POST /spatial-positions`, `GET /spatial-positions`, `GET /spatial-positions/:id`, `PUT /spatial-positions/:id`, `DELETE /spatial-positions/:id`: CRUD compatible actualizado con `matchId` y `targetType`.

## 4. Simulador Python
- `scripts/simulate_tracking.py`: consulta la pizarra del partido o recibe IDs, genera coordenadas aleatorias continuas `(x, y)` para cada jugador participante y la pelota, y las envía al backend para que las guarde y las transmita por WebSocket al frontend.
