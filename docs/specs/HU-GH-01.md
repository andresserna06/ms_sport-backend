# HU-GH-01 – Interactuar mediante chat individual

## Historia

**Módulo:** Comunicación entre usuarios mediante chat (no es chatbot).

**Historia de usuario:** Como hincha, quiero comunicarme mediante un chat privado con otros hinchas o jugadores registrados en la plataforma, utilizando su correo electrónico, para intercambiar mensajes de manera directa y en tiempo real.

**Criterios de aceptación** (numerados para la trazabilidad):

- C1. El hincha debe estar previamente registrado y autenticado en el sistema.
- C2. Desde el módulo de hinchas se debe poder acceder a la funcionalidad de chat.
- C3. El sistema debe permitir iniciar una conversación ingresando el correo electrónico del destinatario.
- C4. El destinatario debe estar registrado en la plataforma como hincha o jugador.
- C5. Si el destinatario no está disponible, el sistema debe informar al usuario.
- C6. Cada conversación debe estar conformada únicamente por dos usuarios.
- C7. Si ya existe una conversación entre ambos usuarios, el sistema debe permitir continuarla sin crear una nueva.
- C8. El sistema debe permitir enviar y recibir mensajes de texto en tiempo real.
- C9. Cada mensaje debe permitir identificar su remitente, contenido, fecha y hora de envío.
- C10. El sistema debe conservar el historial de mensajes de cada conversación.
- C11. El usuario debe poder consultar sus conversaciones existentes.
- C12. Los mensajes de una conversación únicamente podrán ser consultados por sus participantes.
- C13. No se debe permitir el envío de mensajes vacíos.
- C14. Para esta versión no se contempla la creación de grupos ni las conversaciones con más de dos participantes.

**Indicación del docente:** interfaz requerida y **obligatoriamente debe aplicarse el concepto de web sockets**.

## Decisiones del grupo (resueltas antes de esta especificación)

| # | Tema | Decisión |
|---|---|---|
| D1 | Cómo identifica ms_sports al usuario | **Sin secreto compartido.** ms_security valida el token: su endpoint `POST /api/internal/security/permissions-validation` es `.authenticated()`, así que rechaza (401) firmas inválidas, tokens vencidos y sesiones cerradas (logout). Solo después ms_sports lee del token `sub` (id del usuario), `email`, `name` y `roles` (`src/authentication/`). En REST esa validación ya la hace el guard global; en el socket la hace el middleware del handshake. Resuelve para el chat el [PENDIENTE] de `AGENTS.md` "Cómo valida ms_sports el JWT" |
| D2 | Cómo se encuentra al destinatario por correo | Nuevo endpoint en ms_security `GET /api/users/by-email?email=`, con permiso para los roles hincha y jugador. `GET /api/users/selector` no sirve: es solo del administrador deportivo y expondría todos los correos |
| D3 | Quién puede iniciar una conversación | Cualquier usuario autenticado con perfil activo de `Fan` o de `Player` |
| D4 | Qué es "destinatario no disponible" (C5) | El correo no existe en ms_security, el usuario está inactivo, o no tiene perfil activo de `Fan` ni de `Player`. **No** significa "no está conectado": los mensajes se guardan y se leen después |

## Estado real del código (evidencia)

| Necesidad | Qué existe hoy | Consecuencia |
|---|---|---|
| Autorización REST | `RemotePermissionGuard` global (`APP_GUARD`, `src/authorization/`). Pregunta a ms_security `POST /api/internal/security/permissions-validation` y responde 401 sin token / 403 sin permiso. Solo devuelve `{ allowed }` | Cubre el permiso por rol, pero **no** dice quién es el usuario: hace falta leer el JWT (D1) |
| Errores 401/403 | `ErrorCase.UNAUTHORIZED`, `FORBIDDEN`, `SERVICE_UNAVAILABLE` ya existen y el filtro global los traduce | No se agregan casos nuevos |
| WebSockets | `@nestjs/websockets`, `@nestjs/platform-socket.io` y `socket.io` ya están en `main` (los instaló HU-GC-09, gateway `/tracking` sin autenticación). `RemotePermissionGuard` ya deja pasar los contextos que no son HTTP (`fix(authorization): skip HTTP guard checks on WebSocket contexts`) | No se instalan paquetes ni se toca el guard. El gateway `/chat` sigue la misma configuración de CORS que `/tracking` |
| Perfiles | `Fan.userId` (único) y `Player.userId` (único), ambos con `active`. `PlayerRepository.existsByUserId` existe; para `Fan` no hay búsqueda por `userId` | Hace falta consultar "¿este userId tiene Fan o Player activo?" sin importar repositorios ajenos (puerto, ver Modelo) |
| Usuarios en ms_security | `HttpSecurityUserClient` (notificaciones) obtiene nombre y correo por id. No hay búsqueda por correo | Se necesita D2 |
| JWT de ms_security | HS256, `sub` = id del usuario, claims `email`, `name`, `roles`, `permissions` | Una vez validado por ms_security, basta para identificar al usuario. En REST, ms_security se consulta en cada petición (guard global de permisos). En el socket, solo al conectar, no en cada mensaje |

## Dependencias

- **Historias o módulos previos:** `fans` y `players` (perfiles con `userId`), `authorization` (guard global).
- **ms_security (otro repositorio, coordinar con el integrante que agrega permisos en `feature/permissions-gc10-ge03-ge04`):**
  - `GET /api/users/by-email?email=` (D2).
  - Permisos para los roles hincha y jugador en `PermissionDataSeeder`. Sin ellos el guard responde 403 y el socket rechaza la conexión:
    - `POST /chat/conversations`, `GET /chat/conversations`, `GET /chat/conversations/{id}/messages` (REST).
    - `GET /chat`: permiso del namespace de Socket.IO, que se valida al conectar.
- **Archivos compartidos que se tocarán (avisar al grupo):**
  - `app.module.ts`: registrar `ChatModule` (una línea). `AuthenticationModule` no se registra en la raíz: lo importa `ChatModule`.
  - `.ai/skills/modelo-relacional/SKILL.md` (glosario) y `AGENTS.md` (cerrar el `[PENDIENTE]` "Cómo valida ms_sports el JWT"), en la rama `chore/ia-chat-glossary`.
- **No se necesita** `JWT_SECRET` ni ninguna variable de entorno nueva: se usa `MS_SECURITY`, que ya existe.

## Modelo

Glosario (se agrega a `modelo-relacional`):

| Historias | Entidad en código | Tabla |
|---|---|---|
| Conversación | `Conversation` | `conversations` |
| Mensaje | `Message` | `messages` |

**Conversation**

| Campo | Columna | Tipo / restricción |
|---|---|---|
| id | `id` | PK autoincremental |
| userOneId | `user_one_id` | int, obligatorio. El menor de los dos ids de usuario |
| userTwoId | `user_two_id` | int, obligatorio. El mayor de los dos ids de usuario |
| createdAt | `created_at` | fecha de creación |
| lastMessageAt | `last_message_at` | fecha, nullable. Para ordenar la lista |

- `UNIQUE (user_one_id, user_two_id)`: dos personas tienen como máximo una conversación (C6, C7).
- Los ids se guardan ordenados (`userOneId < userTwoId`), así A→B y B→A son la misma fila.
- Los usuarios viven en ms_security: no hay FK a otra base, igual que `Fan.userId`.

**Message**

| Campo | Columna | Tipo / restricción |
|---|---|---|
| id | `id` | PK autoincremental |
| conversationId | `conversation_id` | int, obligatorio, FK a `conversations` (`RESTRICT`) |
| senderUserId | `sender_user_id` | int, obligatorio. Debe ser uno de los dos participantes |
| content | `content` | varchar(1000), obligatorio, sin espacios al inicio ni al final |
| sentAt | `sent_at` | datetime(6), asignada por el servidor |

- Índice `(conversation_id, sent_at)` para el historial ordenado (C10).

**Puerto de participantes** (`ChatParticipantDirectory`, interfaz + token, principio D):
- Buscar un usuario de ms_security por correo → `{ id, name, email, active } | null`.
- Obtener nombre y correo de un usuario por id (para mostrar al otro participante).
- Saber si un `userId` tiene perfil activo de `Fan` o de `Player` y cuál (`FAN`, `PLAYER` o ambos).

## Endpoints

Todas las rutas exigen `Authorization: Bearer <token>`. El guard global revisa el permiso; el chat lee el usuario del token.

| Método | Ruta | Body | Éxito | Errores |
|---|---|---|---|---|
| POST | `/chat/conversations` | `{ "email": "..." }` | **201** con la conversación creada; **200** con la existente si ya había una (C7) | 400 correo con formato inválido (validación DTO) · 400 `INVALID_OPERATION` "No puede iniciar una conversación consigo mismo" · 404 `NOT_FOUND` "El destinatario no está disponible" (D4) · 403 `FORBIDDEN` si quien inicia no tiene perfil activo de hincha o jugador · 401 / 403 del guard |
| GET | `/chat/conversations` | — | 200, lista de mis conversaciones ordenada por `lastMessageAt` (las más recientes primero; las que no tienen mensajes, por `createdAt`) | 401 / 403 |
| GET | `/chat/conversations/:id/messages` | — | 200, mensajes en orden de envío (más antiguos primero) | 400 id no numérico · 404 `NOT_FOUND` "No existe la conversación con id X" · 403 `FORBIDDEN` "No participa en esta conversación" (C12) |

**Respuesta de conversación:** `{ id, participant: { userId, name, email, profiles: ["FAN" | "PLAYER"] }, lastMessage: { id, senderUserId, content, sentAt } | null, createdAt, lastMessageAt }`. `participant` es siempre **el otro** usuario.

**Respuesta de mensaje:** `{ id, conversationId, senderUserId, content, sentAt }` (C9).

## WebSocket

- Librería: Socket.IO. Namespace **`/chat`**.
- **Conexión:** el cliente envía el token sin el prefijo `Bearer` en `auth.token` del handshake. El servidor lo valida con ms_security contra el permiso `GET /chat` (D1). Si falta, no es válido o la sesión está cerrada, **rechaza la conexión** (`connect_error` con mensaje "No autorizado" y `data.errorCase = "UNAUTHORIZED"`); sin permiso, "No tiene permiso para realizar esta acción" (`FORBIDDEN`); si ms_security no responde, `SERVICE_UNAVAILABLE`. Al conectar, el socket entra a la sala `user:<userId>`.
- **CORS:** limitado al frontend (`origin: 'http://localhost:3000'`, el mismo origen que `app.enableCors` en `main.ts`). No se usa `origin: true` como en `/tracking` porque el chat maneja conversaciones privadas.
- **Evento `message:send`** (cliente → servidor), payload `{ conversationId, content }`:
  1. Valida el payload (`conversationId` entero positivo, `content` texto recortado de 1 a 1000 caracteres).
  2. Verifica que la conversación exista y que el usuario participe.
  3. Guarda el mensaje con `sentAt` del servidor y actualiza `lastMessageAt` (misma transacción).
  4. Emite **`message:new`** con la respuesta de mensaje a las salas `user:<userOneId>` y `user:<userTwoId>`.
  5. Responde al emisor por *acknowledgement*: `{ ok: true, message }` o `{ ok: false, errorCase, message }`.
- Los mensajes **solo se envían por socket** (C8). Por REST solo se consultan. No hay endpoint REST para enviar.
- El remitente siempre es el usuario del token; nunca se acepta un `senderUserId` del cliente.

## Reglas de negocio

| # | Regla | Criterio | Error si se incumple |
|---|---|---|---|
| R1 | Toda ruta y toda conexión de socket requieren un token válido con sesión activa en ms_security | C1 | 401 `UNAUTHORIZED` / conexión rechazada |
| R2 | Quien inicia la conversación debe tener perfil activo de `Fan` o de `Player` | C1, D3 | 403 `FORBIDDEN` "Debe tener un perfil de hincha o jugador para usar el chat" |
| R3 | El correo del destinatario debe tener formato válido | C3 | 400 (validación DTO) |
| R4 | El destinatario debe existir en ms_security, estar activo y tener perfil activo de `Fan` o `Player` | C4, C5, D4 | 404 `NOT_FOUND` "El destinatario no está disponible" |
| R5 | No se puede iniciar una conversación consigo mismo | C6 | 400 `INVALID_OPERATION` |
| R6 | Si ya existe la conversación entre los dos usuarios se devuelve esa (200), no se crea otra | C6, C7 | — |
| R7 | Una conversación tiene exactamente dos participantes; no hay grupos | C6, C14 | — (el modelo no lo permite) |
| R8 | Solo los participantes consultan los mensajes o envían mensajes en una conversación | C12 | 403 `FORBIDDEN` "No participa en esta conversación" |
| R9 | El contenido no puede estar vacío ni ser solo espacios; máximo 1000 caracteres | C13 | 400 / ack `{ ok: false }` |
| R10 | `sentAt` lo asigna el servidor | C9 | — |
| R11 | Los mensajes no se editan ni se eliminan en esta versión | C10 | — (no hay endpoint) |
| R12 | Si ms_security no responde al buscar el destinatario, no se crea la conversación | C5 | 503 `SERVICE_UNAVAILABLE` "No se pudo consultar el destinatario, intente más tarde" |
| R13 | No se envían mensajes si el otro participante dejó de estar disponible (D4); el historial sigue consultable | C5, P3 | ack `{ ok: false, errorCase: "INVALID_STATE" }` "El destinatario ya no está disponible" |

## Trazabilidad de criterios

| Criterio | Cómo se cumple |
|---|---|
| C1 Registrado y autenticado | R1 (token en REST y socket), R2 |
| C2 Acceso desde el módulo de hinchas | Frontend: opción "Chat" en el menú del módulo de hinchas |
| C3 Iniciar con el correo | `POST /chat/conversations { email }`, R3 |
| C4 Destinatario hincha o jugador | R4 con el puerto de participantes |
| C5 Informar si no está disponible | R4 → 404 con mensaje; R12 → 503; R13 al enviar |
| C6 Solo dos usuarios | Modelo `userOneId`/`userTwoId`, R5, R7 |
| C7 Continuar la existente | `UNIQUE (user_one_id, user_two_id)` + R6 (200) |
| C8 Tiempo real | Socket `/chat`: `message:send` → `message:new` |
| C9 Remitente, contenido, fecha y hora | `Message.senderUserId`, `content`, `sentAt` (R10) |
| C10 Conservar el historial | Tabla `messages` + `GET /chat/conversations/:id/messages`, R11 |
| C11 Consultar mis conversaciones | `GET /chat/conversations` |
| C12 Solo los participantes | R8 en REST y en socket |
| C13 Sin mensajes vacíos | R9 |
| C14 Sin grupos | R7 |

## Casos límite

- Correo con mayúsculas o espacios: se recorta y se compara sin distinguir mayúsculas.
- Dos usuarios inician la conversación al mismo tiempo: el índice único evita el duplicado; el segundo intento devuelve la existente (200).
- Usuario que es hincha y jugador a la vez: `profiles` devuelve los dos.
- Destinatario que luego se desactiva: la conversación y su historial se conservan y se pueden consultar, pero no se le pueden enviar mensajes nuevos (R13).
- Mensaje a una conversación inexistente por socket: ack `{ ok: false, errorCase: "NOT_FOUND" }`.
- Usuario conectado en dos pestañas: ambas reciben `message:new` porque están en la misma sala `user:<id>`.
- Token que expira o sesión cerrada (logout) con el socket abierto: la conexión sigue hasta que se cierra, porque el token solo se valida al conectar; al reconectar ms_security lo rechaza. Riesgo aceptado en esta versión. El frontend debe desconectar el socket al cerrar sesión.

## Frontend

- **¿Tiene pantalla?** Sí (interfaz requerida). Se hace en el repositorio del frontend con su propio `AGENTS.md`.
- `ChatPage.tsx` con tres zonas: lista de conversaciones, mensajes de la conversación seleccionada con caja de envío, e "Iniciar conversación" por correo.
- Consume `POST/GET /chat/conversations`, `GET /chat/conversations/:id/messages` y el socket `/chat` (`socket.io-client`) a través de `IChatService` / `chatService.ts`.
- Opción "Chat" dentro del módulo de hinchas (C2).
- Fuera del alcance de la historia (extras opcionales de la maqueta): estado "en línea", contador de no leídos, doble check, buscador.

## Preguntas resueltas

- **P1. Historial:** se devuelve completo, sin paginación, en esta versión.
- **P2. Guard global en el socket:** resuelto en `main` por HU-GC-09 (`fix(authorization): skip HTTP guard checks on WebSocket contexts`): el guard deja pasar los contextos que no son HTTP. El chat no toca ese archivo; el socket se autentica en el handshake.
- **P3. Destinatario desactivado:** si el otro participante deja de estar disponible (D4) después de creada la conversación, el envío responde ack `{ ok: false, errorCase: "INVALID_STATE", message: "El destinatario ya no está disponible" }`. El historial sigue visible. Se agrega como regla R13.
- **P4. Puerto:** ms_sports corre en el **3001** (`PORT=3001` en `.env`). El cliente de Socket.IO del frontend se conecta a ese puerto. El `[PENDIENTE]` de `AGENTS.md` se actualiza en la rama de configuración de IA.

## Preguntas abiertas

- Ninguna.
