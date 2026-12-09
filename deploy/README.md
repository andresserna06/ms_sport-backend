# Despliegue de JPA Sports con Docker

Levanta las 6 piezas del sistema con un solo comando:

| Contenedor | Qué es | Puerto en tu máquina |
|---|---|---|
| `frontend` | React (compilado) servido con nginx | http://localhost:3000 |
| `ms-security` | Spring Boot: usuarios, roles, permisos, JWT | 8181 |
| `ms-sports` | NestJS: negocio deportivo, apuestas, chat | 3001 |
| `ms-notificaciones` | FastAPI: correos con Gmail | 8000 |
| `security-db` | MySQL 8 de ms_security | 3307 |
| `sports-db` | MySQL 8 de ms_sports | 3308 |

## 1. Estructura de carpetas (obligatoria)

Los 4 repositorios deben estar clonados uno al lado del otro, con estos nombres:

```
<cualquier carpeta>/
├── Backend/
│   ├── ms_sports/            <- github.com/andresserna06/ms_sport-backend
│   │   └── deploy/           <- este docker-compose.yml
│   └── ms_security/          <- github.com/andresserna06/ms_seguridad
├── Frontend/                 <- github.com/andresserna06/ms_security-frontend
└── Notificaciones/
    └── ms_notificaciones/    <- github.com/lauramedina22/ms_notificaciones
        └── credentials/      <- credentials.json y token.pickle de Gmail (no están en Git)
```

Cada repositorio debe estar en la rama `main`.

## 2. Requisitos

- Docker Desktop encendido.
- Unos 4 GB de RAM libres.
- Los puertos 3000, 3001, 8000, 8181, 3307 y 3308 libres: apaga los servicios que tengas corriendo en local.
- La carpeta `credentials/` de ms_notificaciones (pídela por privado). Sin ella no salen los correos ni el código 2FA.

## 3. Configuración

En esta carpeta (`Backend/ms_sports/deploy`):

1. Copia `.env.example` a `.env` y llena las contraseñas y `JWT_SECRET` (cualquier valor largo).
2. Opcional, para arrancar con datos: pon los dumps en
   `initdb/security/01-security-data.sql` y `initdb/sports/01-sports-data.sql` (pídelos por privado).
   Solo se cargan la primera vez, cuando los volúmenes están vacíos. Sin dumps, las bases arrancan
   vacías: ms_security crea roles y permisos, y ms_sports aplica todas sus migraciones.

`.env` y los dumps nunca se suben a Git (tienen contraseñas y datos de usuarios).

## 4. Comandos

```
docker compose up --build -d     # construir y levantar todo
docker compose ps                # ver el estado
docker compose logs -f ms-sports # ver los logs de un servicio
docker compose down              # apagar (los datos se conservan)
docker compose down -v           # apagar y BORRAR los datos (vuelve a cargar los dumps)
```

La primera vez tarda unos minutos (descarga imágenes y compila). Luego abre http://localhost:3000.

## 5. Modo desarrollo (hot reload)

Monta el código de cada repo dentro de su contenedor: al guardar un archivo, ese servicio se recarga solo.

```
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build -d
```

| Servicio | Qué pasa al guardar | Tiempo aprox. |
|---|---|---|
| frontend | Vite actualiza el navegador (HMR) | 1-2 s |
| ms-notificaciones | uvicorn se reinicia | 2 s |
| ms-sports | `nest start --watch` recompila y reinicia | 10-20 s |
| ms-security | recompila con Maven y DevTools reinicia | 20-40 s |

Un `npm install` o cambio en `package.json`/`pom.xml` requiere volver a correr el comando con `--build`.
Para volver a producción: `docker compose down` y `docker compose up --build -d` (sin el archivo dev).
El modo desarrollo usa más RAM (unos 2,5 GB entre los 6 contenedores).

## 6. Pagos con ePayco (opcional)

Por defecto los pagos usan la pasarela de pruebas (`PAYMENT_GATEWAY_PROVIDER=fake`). Para ePayco real:

1. Corre ngrok en tu máquina: `ngrok http --url=TU-DOMINIO.ngrok-free.dev 3001`.
2. En `.env`: `PAYMENT_GATEWAY_PROVIDER=epayco`, las 4 llaves `EPAYCO_*`,
   `PUBLIC_BASE_URL=https://TU-DOMINIO.ngrok-free.dev` y
   `EPAYCO_RESPONSE_URL=https://TU-DOMINIO.ngrok-free.dev/payments/response`.
3. `docker compose up -d ms-sports` para aplicar el cambio.

## Cómo está armado

- Los servicios se hablan por nombre dentro de la red de Docker (`http://ms-security:8181`,
  `http://ms-notificaciones:8000`, `sports-db:3306`). Los nombres usan guion y no guion bajo porque Java
  rechaza el `_` en un nombre de host. Toda la configuración llega por variables de entorno.
- ms_sports aplica sus migraciones pendientes al arrancar (`DB_MIGRATIONS_RUN=true`).
- Cada servicio espera a que su base de datos esté sana (healthcheck) antes de arrancar.
- El frontend se compila con las URLs que ve el navegador (`localhost:8181` y `localhost:3001`).
- Cada base de datos guarda sus datos en su propio volumen (`security_data`, `sports_data`).
