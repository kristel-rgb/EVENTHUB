# EventHub

Plataforma Full Stack de gestión de eventos y reservaciones: catálogo público, compra de entradas con código QR, panel para organizaciones y lugares de eventos, validación de entradas en la puerta, reseñas, reportes descargables y administración general.

Proyecto Final · Programación II · equipo de 4 integrantes.

| | |
|---|---|
| **Sitio publicado** | https://d27k4jvvrdzh1k.cloudfront.net |
| **Documentación interactiva de la API (Swagger)** | https://d27k4jvvrdzh1k.cloudfront.net/api/docs |
| **Estado de la API** | https://d27k4jvvrdzh1k.cloudfront.net/api/v1/health |
| **Repositorio** | https://github.com/kristel-rgb/EVENTHUB |

---

## Índice

1. [Índice de entregables](#1-índice-de-entregables)
2. [Equipo y responsabilidades](#2-equipo-y-responsabilidades)
3. [Tecnologías](#3-tecnologías)
4. [Estructura del repositorio](#4-estructura-del-repositorio)
5. [Arquitectura general](#5-arquitectura-general)
6. [Diagramas de componentes](#6-diagramas-de-componentes)
7. [Base de datos](#7-base-de-datos)
8. [Endpoints de la API](#8-endpoints-de-la-api)
9. [Instalación local](#9-instalación-local)
10. [Variables de entorno](#10-variables-de-entorno)
11. [Integraciones externas](#11-integraciones-externas)
12. [Despliegue en AWS](#12-despliegue-en-aws)
13. [Pruebas automatizadas](#13-pruebas-automatizadas)
14. [Seguridad](#14-seguridad)
15. [Historial y forma de trabajo con Git](#15-historial-y-forma-de-trabajo-con-git)

---

## 1. Índice de entregables

Dónde encontrar cada punto pedido en la entrega.

### 1. Código fuente

| Entregable | Dónde |
|---|---|
| Repositorio Git | https://github.com/kristel-rgb/EVENTHUB |
| Historial de commits | [Commits en GitHub](https://github.com/kristel-rgb/EVENTHUB/commits/main) · [Pull Requests](https://github.com/kristel-rgb/EVENTHUB/pulls?q=is%3Apr) · [sección 15](#15-historial-y-forma-de-trabajo-con-git) |
| Código del frontend | [`frontend/`](frontend/) |
| Código del backend | [`backend/`](backend/) |
| Configuración de infraestructura | [`cloud/`](cloud/) (correos, S3, reportes y Lambdas) · [`deploy/`](deploy/) (scripts de actualización y PM2) · [`docs/despliegue/`](docs/despliegue/README.md) (EC2, CloudFront, grupos de seguridad) |

### 2. Documentación técnica

| Entregable | Dónde |
|---|---|
| README | Este archivo · [frontend](frontend/README.md) · [backend](backend/README.md) |
| Arquitectura general | [Sección 5](#5-arquitectura-general) · [frontend §5](frontend/README.md#5-arquitectura) · [despliegue](docs/despliegue/README.md#cómo-está-montado-resumen) |
| Diagrama de componentes | [Sección 6](#6-diagramas-de-componentes) · [frontend §6](frontend/README.md#6-diagrama-de-componentes) |
| Diagrama de base de datos | [`docs/base-de-datos/`](docs/base-de-datos/README.md#1-diagrama-de-relaciones) |
| Documentación de endpoints | [Swagger publicado](https://d27k4jvvrdzh1k.cloudfront.net/api/docs) · [`docs/api/`](docs/api/README.md) |
| Instrucciones de instalación | [Sección 9](#9-instalación-local) · [despliegue en AWS](docs/despliegue/README.md) |
| Variables de entorno (sin valores secretos) | [Sección 10](#10-variables-de-entorno) · [`backend/.env.example`](backend/.env.example) · [`cloud/.env.example`](cloud/.env.example) |
| Integraciones externas | [Sección 11](#11-integraciones-externas) |

### 3. Evidencias

Todas indexadas en [`docs/evidencias/`](docs/evidencias/README.md).

| Entregable | Dónde |
|---|---|
| Capturas de funcionamiento | [`docs/despliegue/capturas/`](docs/despliegue/capturas/) (sitio publicado) · [`docs/capturas/frontend/`](docs/capturas/frontend/) (todas las pantallas) · [`docs/evidence/backend-admin/`](docs/evidence/backend-admin/) |
| Correos enviados | [`docs/evidencias/` §2](docs/evidencias/README.md#2-correos-enviados-amazon-ses) |
| Reportes generados | [`docs/evidencias/` §3](docs/evidencias/README.md#3-reportes-generados-lambda--api-gateway--s3-) |
| Ejecución automática del cron job | [`docs/evidencias/` §4](docs/evidencias/README.md#4-ejecución-automática-del-cron-job-eventbridge-scheduler--lambda-) |
| Almacenamiento en S3 | [`docs/evidencias/` §5](docs/evidencias/README.md#5-almacenamiento-en-s3-) |
| Pruebas automatizadas | [`docs/evidencias/pruebas/`](docs/evidencias/pruebas/) (187 pruebas de backend y 78 de frontend, todas pasan) |

---

## 2. Equipo y responsabilidades

| Integrante | Área | Responsabilidades principales |
|---|---|---|
| Persona 1 | **Frontend y despliegue** | Aplicación Nuxt completa (público, cliente, organización y Super Admin), accesibilidad, pruebas del frontend, integración con la API, despliegue en EC2 y CloudFront. Además completó en el backend los endpoints que faltaban para conectar el frontend (reservaciones, entradas, validación en la puerta, panel, reseñas, feed y reportes: PR #3) y la renovación de sesión (PR #4) |
| Persona 2 | **Autenticación y administración** | Registro, inicio de sesión, JWT y refresh token, Google OAuth, recuperación de contraseña, cuentas, permisos, categorías y moderación |
| Persona 3 | **Eventos, reservaciones y entradas** | Catálogo, gestión de eventos, compra sin sobreventa, entradas con QR firmado, validación en la puerta, reseñas y estadísticas |
| Persona 4 | **Servicios en la nube** | Amazon SES (correos), S3 (imágenes y reportes), Lambda + API Gateway (reportes CSV/PDF), EventBridge Scheduler + Lambda (tareas programadas) |

El reparto completo está en [`EventHub_Division_Completa_4_Integrantes.docx`](EventHub_Division_Completa_4_Integrantes.docx).

---

## 3. Tecnologías

| Capa | Tecnologías |
|---|---|
| Frontend | Nuxt 4 (Vue 3, TypeScript), Pinia, @nuxt/icon (Lucide), @nuxt/fonts, Vitest |
| Backend | Node.js, Express, Mongoose 8, JSON Web Tokens, bcrypt, Helmet, express-rate-limit, express-validator, Swagger UI, Jest + Supertest + mongodb-memory-server |
| Base de datos | MongoDB Atlas (M0), con transacciones para la compra de entradas |
| Nube | AWS: EC2, CloudFront, SES, S3, Lambda, API Gateway, EventBridge Scheduler · Google OAuth 2.0 |
| Operación | PM2 (procesos y arranque automático), nvm (Node 22), Amazon Linux 2023 |

---

## 4. Estructura del repositorio

```
EVENTHUB/
├── frontend/              Aplicación Nuxt (páginas, componentes, composables, pruebas)
├── backend/               API REST Express
│   ├── src/
│   │   ├── routes/        Rutas y middlewares de cada recurso
│   │   ├── controllers/   Entrada y salida HTTP
│   │   ├── services/      Reglas de negocio
│   │   ├── repositories/  Consultas y transacciones a MongoDB
│   │   ├── models/        Esquemas de Mongoose
│   │   ├── validators/    Validación de datos de entrada
│   │   ├── middlewares/   Autenticación, permisos, límites, errores
│   │   └── config/        Variables de entorno y Swagger
│   ├── scripts/seed.js    Carga de datos de prueba
│   └── tests/             Pruebas automatizadas
├── cloud/                 Integración con AWS (Persona 4)
│   ├── correos.js         Plantillas de correo
│   ├── email.js           Envío con Amazon SES
│   ├── storage.js         URLs firmadas para subir imágenes a S3
│   ├── reportes.js        Pedir reportes a la Lambda y firmar la descarga
│   └── lambdas/
│       ├── reportes/      Lambda que genera CSV y PDF y los guarda en S3
│       └── tareas/        Lambda programada que llama a la tarea interna del backend
├── deploy/                Scripts de actualización de los servidores y configuración de PM2
└── docs/
    ├── api/               Documentación de endpoints
    ├── base-de-datos/     Modelos, diagrama y reglas de negocio
    ├── despliegue/        Guía de actualización y evidencia del despliegue en AWS
    ├── evidencias/        Índice de evidencias y resultados de pruebas
    ├── capturas/          Capturas de todas las pantallas
    └── evidence/          Evidencias del módulo de administración
```

---

## 5. Arquitectura general

Un solo dominio (CloudFront) sirve el sitio y la API. Así las cookies de sesión son del mismo sitio y no hay problemas de CORS.

```mermaid
flowchart LR
    U["Navegador<br/>(persona usuaria)"] -->|HTTPS| CF["Amazon CloudFront"]

    subgraph AWS_P1["AWS · Persona 1"]
        CF -->|"/api/*"| BE["EC2 backend<br/>Express + PM2 · puerto 4000"]
        CF -->|"resto de rutas"| FE["EC2 frontend<br/>Nuxt SSR + PM2 · puerto 3000"]
    end

    FE -->|"SSR: datos de la API"| CF
    BE --> DB[("MongoDB Atlas<br/>base eventhub")]
    BE -->|"Google OAuth 2.0"| G["Google"]

    subgraph AWS_P4["AWS · Persona 4"]
        SES["Amazon SES<br/>correos"]
        S3[("Amazon S3<br/>events/ · reports/")]
        APIGW["API Gateway<br/>+ Lambda reportes"]
        EB["EventBridge Scheduler"] --> LT["Lambda tareas"]
    end

    BE -->|"enviar correo"| SES
    BE -->|"URL firmada de subida"| S3
    U -->|"PUT imagen (URL firmada)"| S3
    U -->|"GET imagen pública"| S3
    BE -->|"pedir reporte"| APIGW
    APIGW --> S3
    LT -->|"POST /internal/jobs/run<br/>x-job-secret"| CF
```

**Flujo de una compra:**
1. El navegador pide `POST /api/v1/events/:id/reservations` a CloudFront, que lo pasa al backend.
2. El backend valida la sesión (JWT) y, **dentro de una transacción de MongoDB**, descuenta los cupos solo si siguen disponibles, así que no hay sobreventa.
3. Crea la reservación y las entradas con un **QR firmado con HMAC-SHA256**.
4. Envía el correo con las entradas por SES. Si el correo falla, la compra igual queda hecha.

**Tareas programadas:** EventBridge Scheduler ejecuta la Lambda de tareas, que llama a `POST /api/v1/internal/jobs/run` con un secreto compartido. El backend marca como finalizados los eventos que ya pasaron y envía los recordatorios de los eventos de las próximas 24 horas, una sola vez por persona.

---

## 6. Diagramas de componentes

### Backend (capas)

```mermaid
flowchart TD
    R["routes/<br/>rutas + middlewares"] --> C["controllers/<br/>HTTP: leer petición, responder"]
    C --> S["services/<br/>reglas de negocio"]
    S --> RP["repositories/<br/>consultas y transacciones"]
    RP --> M["models/<br/>esquemas Mongoose"]
    M --> DB[("MongoDB")]

    MW["middlewares/<br/>authenticate · authorize · rate limit · organizer-access · errores"] -.-> R
    V["validators/<br/>express-validator"] -.-> R
    S --> CL["cloud/<br/>SES · S3 · reportes"]
    S --> U["utils/<br/>QR firmado · alcance del organizador · formatos"]
```

| Módulo | Rutas principales | Servicio |
|---|---|---|
| Autenticación | `/auth/*` | `auth.service.js`, `google-auth.service.js`, `verification.service.js`, `password.service.js` |
| Perfil | `/me`, `/me/password`, `/me/complete-profile` | `profile.service.js` |
| Catálogo | `/events`, `/categories`, `/locations` | `catalogue.service.js` |
| Gestión de eventos | `/organizer/events*` | `event-management.service.js` |
| Reservaciones y entradas | `/events/:id/reservations`, `/me/tickets`, `/me/reservations*` | `reservations.service.js` |
| Validación en la puerta | `/tickets/validate`, `/organizer/checkin*` | `checkin.service.js` |
| Panel del organizador | `/organizer/stats`, `/organizer/reservations*` | `organizer.service.js` |
| Reseñas | `/events/:id/reviews`, `/reviews/:id` | `reviews.service.js` |
| Administración | `/admin/*` | `admin-*.service.js` (cuentas, permisos, categorías, moderación, estadísticas) |
| Archivos y reportes | `/files/upload-intent`, `/reports*` | `cloud/storage.js`, `reports.service.js` |
| Inicio del cliente | `/me/feed` | `feed.service.js` |
| Tareas programadas | `/internal/jobs/run` | finalizar eventos y `event-reminders.service.js` |

### Frontend

El diagrama de componentes, páginas y composables está en [`frontend/README.md` §6](frontend/README.md#6-diagrama-de-componentes).

---

## 7. Base de datos

MongoDB Atlas, base `eventhub`. El **diagrama de relaciones**, cada colección con sus campos e índices, y las reglas de negocio que dependen de la base (compra sin sobreventa, cancelaciones, validación de entradas) están en [`docs/base-de-datos/README.md`](docs/base-de-datos/README.md).

Modelos (`backend/src/models/`): `User`, `Category`, `Event`, `Reservation`, `Ticket`, `Review`, `EventUpdate`, `EventReminder`, `Report`, y los de seguridad: `Session`, `EmailToken`, `GoogleLoginCode` y `AuditLog`.

---

## 8. Endpoints de la API

- **Swagger (interactivo):** https://d27k4jvvrdzh1k.cloudfront.net/api/docs. Localmente: `http://localhost:4000/api/docs`.
- **Guía escrita:** [`docs/api/README.md`](docs/api/README.md), con convenciones, formato de errores, quién puede usar cada ruta, ejemplos de petición y respuesta, y códigos de error.

Base: `/api/v1`. Las respuestas de error siempre tienen la forma `{ code, message, details }`.

---

## 9. Instalación local

**Requisitos:** Node.js 20 o superior (en producción se usa la 22), npm y Git. Una base MongoDB que soporte **transacciones**: un clúster gratuito de MongoDB Atlas, o MongoDB local configurado como *replica set*. Con un MongoDB local simple, la compra de entradas falla.

```bash
git clone https://github.com/kristel-rgb/EVENTHUB.git
cd EVENTHUB
```

**Backend:**
```bash
cd backend
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
# completar MONGODB_URI, JWT_*, QR_SECRET, CORS_ORIGINS=http://localhost:3000 y SEED_* (ver sección 10)
npm --prefix ../cloud ci      # dependencias de la integración con AWS
npm ci
npm run seed                  # datos de prueba (BORRA la base indicada: solo en desarrollo)
npm run dev                   # http://localhost:4000/api/v1/health
```

**Frontend** (en otra terminal):
```bash
cd frontend
cp .env.example .env          # NUXT_PUBLIC_API_BASE=http://localhost:4000/api/v1
npm ci
npm run dev                   # http://localhost:3000
```

Sin las claves de AWS ni de Google, el sitio funciona igual: solo no se envían correos, no se suben imágenes, no se generan reportes y no se puede entrar con Google.

**Cuentas de prueba** (creadas por el seed): `organizador1` … `organizador5` y `cliente01` … `cliente12`, con la contraseña de `SEED_USER_PASSWORD`. El Super Admin usa `SEED_ADMIN_USERNAME` y `SEED_ADMIN_PASSWORD`. Detalle en [`backend/README.md`](backend/README.md#seed-de-desarrollo).

**Producción:** la instalación en AWS y la forma de actualizarla después de cada cambio están en [`docs/despliegue/README.md`](docs/despliegue/README.md).

---

## 10. Variables de entorno

Ningún archivo `.env` se sube a Git. Estas son todas las variables, **sin valores**.

### Backend (`backend/.env`)

| Variable | Obligatoria | Para qué |
|---|:-:|---|
| `NODE_ENV` | ✓ | `development`, `test` o `production` |
| `PORT` | ✓ | Puerto de la API (4000) |
| `MONGODB_URI` | ✓ | Conexión a MongoDB, incluyendo el nombre de la base (`/eventhub`) |
| `CORS_ORIGINS` | ✓ | Orígenes permitidos, separados por coma (no admite `*`) |
| `FRONTEND_URL` | ✓ | Dirección del sitio, para los enlaces de los correos |
| `TRUST_PROXY` | producción | `1` detrás de CloudFront, para leer la IP real del usuario |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | ✓ | Firmas de los tokens de sesión (textos largos y aleatorios) |
| `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` | — | Duración de los tokens (por defecto 15 minutos y 7 días) |
| `QR_SECRET` | ✓ | Firma de los códigos QR de las entradas; si cambia, los QR ya emitidos dejan de validar |
| `JOB_SECRET` | ✓ | Secreto compartido con la Lambda de tareas programadas |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | Google | Inicio de sesión con Google |
| `AWS_REGION` | AWS | Región de los servicios (`us-east-2`) |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | AWS | Claves del usuario IAM con permisos de SES y S3 |
| `SES_FROM` | AWS | Remitente verificado en SES |
| `S3_BUCKET` | AWS | Bucket de imágenes y reportes |
| `REPORTS_API_URL`, `REPORTS_API_KEY` | AWS | API Gateway de la Lambda de reportes y su clave |
| `SEED_ADMIN_USERNAME`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | seed | Cuenta Super Admin que crea `npm run seed` |
| `SEED_USER_PASSWORD` | — | Contraseña de las cuentas de prueba del seed |

### Frontend (`frontend/.env` o configuración de PM2)

| Variable | Obligatoria | Para qué |
|---|:-:|---|
| `NUXT_PUBLIC_API_BASE` | ✓ | Dirección de la API. Es **pública** (la ve el navegador): nunca poner claves acá |
| `PORT` | producción | Puerto del servidor de Nuxt (3000) |

### Lambdas (configuradas en la consola de AWS)

| Lambda | Variable | Para qué |
|---|---|---|
| Tareas programadas | `BACKEND_URL` | Dominio público del backend (CloudFront) |
| Tareas programadas | `JOB_SECRET` | El mismo valor que en el backend |
| Reportes | `BUCKET` | Bucket donde guarda los CSV y PDF (`reports/`) |

---

## 11. Integraciones externas

| Servicio | Para qué | Cómo se integra |
|---|---|---|
| **MongoDB Atlas** | Base de datos | Mongoose con la URI de `MONGODB_URI`; usuario de aplicación con permiso solo sobre la base `eventhub` |
| **Amazon SES** | Correos: verificación de cuenta, recuperación de contraseña, invitaciones, entradas, cancelaciones y recordatorios | `cloud/email.js` y plantillas en `cloud/correos.js`. Si el envío falla, la operación principal (registro, compra) no se cae y queda registrado en el log |
| **Amazon S3** | Imágenes de los eventos y archivos de reportes | Imágenes: el backend genera una URL firmada (5 min, JPG/PNG/WebP, máx. 5 MB) y el navegador sube **directo a S3**; las imágenes de `events/` se leen públicamente. Reportes: se guardan en `reports/` (privado) y se descargan con una URL firmada de 15 minutos |
| **API Gateway + Lambda (reportes)** | Generar reportes CSV y PDF | El backend envía las filas a la Lambda con una clave de API; la Lambda arma el archivo con PDFKit y lo guarda en S3 |
| **EventBridge Scheduler + Lambda (tareas)** | Cron job | Ejecuta la Lambda periódicamente; la Lambda llama a `POST /api/v1/internal/jobs/run` con el encabezado `x-job-secret`. El backend finaliza los eventos vencidos y envía los recordatorios |
| **Google OAuth 2.0** | Ingresar con Google | El backend redirige a Google, recibe la respuesta en `/api/v1/auth/google/callback` y entrega al frontend un código de un solo uso; la primera vez se pide completar el perfil |
| **Amazon CloudFront + EC2** | Publicación del sitio y la API | Un dominio con HTTPS; `/api/*` al backend y el resto al frontend; sin caché, para no mezclar datos de usuarios |
| **Google Maps (embed)** | Mapa del lugar del evento | `iframe` público sin clave |

Detalle del lado del frontend: [`frontend/README.md` §11](frontend/README.md#11-integraciones-externas).

---

## 12. Despliegue en AWS

- **Guía para actualizar después de cada merge**, con scripts de un solo comando, rollback y problemas comunes: [`docs/despliegue/README.md` Parte 1](docs/despliegue/README.md#parte-1-guía-de-actualización).
- **Evidencia del despliegue**, con recursos, verificaciones e incidentes corregidos: [Parte 2](docs/despliegue/README.md#parte-2-evidencia-del-despliegue).
- Scripts: [`deploy/backend.sh`](deploy/backend.sh), [`deploy/frontend.sh`](deploy/frontend.sh). Configuración de procesos: [`deploy/pm2/`](deploy/pm2/).

---

## 13. Pruebas automatizadas

| Parte | Comando | Resultado |
|---|---|---|
| Backend | `cd backend && npm test` | 27 suites · **187 pruebas**, todas pasan |
| Frontend | `cd frontend && npm run check` | Revisión de tipos + **78 pruebas** + compilación, sin errores |

Qué cubren: registro, ingreso, renovación y cierre de sesión; perfil y contraseña; permisos por tipo de cuenta; catálogo y filtros; gestión de eventos; **compra sin sobreventa con compras simultáneas**; cancelaciones; QR firmado y validación única en la puerta; reseñas; reportes; subida de imágenes; tareas programadas y recordatorios; cabeceras de seguridad y de caché; y del lado del frontend, componentes, validaciones de formularios y flujos de sesión.

Salida completa de la última ejecución: [`docs/evidencias/pruebas/`](docs/evidencias/pruebas/).

---

## 14. Seguridad

- Contraseñas guardadas solo como **hash bcrypt**. Nunca se guardan datos de tarjeta.
- **Token de acceso de 15 minutos** en memoria y **refresh token en cookie `httpOnly`**, renovado automáticamente.
- **Permisos por tipo de cuenta** en cada ruta (`authorize`). Cada organizador solo ve y modifica sus propios eventos y reservaciones.
- **Límites de intentos**: 10 ingresos fallidos cada 15 minutos por IP; 3 correos de recuperación o verificación por hora, por IP y por cuenta.
- **QR firmado con HMAC-SHA256**: una entrada no se puede falsificar ni validar dos veces.
- **Helmet** (cabeceras de seguridad), CORS con orígenes explícitos y `Cache-Control: no-store` en toda la API.
- En AWS: HTTPS obligatorio, puertos de los servidores abiertos **solo para CloudFront**, SSH solo desde la IP de quien administra, y secretos solo en los `.env` de los servidores.

---

## 15. Historial y forma de trabajo con Git

- Historial completo: https://github.com/kristel-rgb/EVENTHUB/commits/main
- Cada cambio se hace en una **rama propia** (`feature/...`, `fix/...`, `docs/...`) y entra a `main` por **Pull Request**, revisado antes del merge.
- Mensajes de commit con el formato **Conventional Commits** (`feat:`, `fix:`, `docs:`, `test:`…).
- Después de cada merge se actualizan los servidores con los scripts de [`deploy/`](deploy/). La guía explica qué script corresponde según las carpetas que cambió el PR.

Para ver el historial desde la terminal:
```bash
git log --oneline --graph --all
git shortlog -sn --all        # commits por integrante
```

---

### Uso de herramientas de inteligencia artificial

La declaración de uso de IA en el desarrollo está en [`frontend/README.md` §20](frontend/README.md#20-uso-de-herramientas-de-ia).
