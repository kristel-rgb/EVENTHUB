# Backend de EventHub

API modular con Express y MongoDB/Mongoose. La base queda preparada para agregar los módulos de negocio y autenticación sin cambiar el prefijo `/api/v1` ni el contrato de middleware.

## Requisitos

- Node.js 18 o superior.
- MongoDB local, o una URI de MongoDB accesible.
- npm.

## Configuración y ejecución

1. Entrá en `backend/` e instalá dependencias:

   ```bash
   cd backend
   npm install
   ```

2. Copiá `.env.example` como `.env` y ajustá `MONGODB_URI`, `PORT` y `CORS_ORIGINS`. La lista de orígenes acepta valores separados por comas; no admite `*` porque CORS usa credenciales.
3. Iniciá MongoDB y levantá el servidor:

   ```bash
   npm run dev
   ```

   Para ejecutar sin modo de desarrollo:

   ```bash
   npm start
   ```

4. Comprobá `GET http://localhost:4000/api/v1/health`. La respuesta de salud es `{ "status": "ok" }`.

El servidor espera una conexión exitosa a MongoDB antes de empezar a escuchar. `npm run dev` usa el modo de observación de Node.js.

## Pruebas

```bash
npm test
```

Jest ejecuta las pruebas con Node.js. Para las pruebas que necesiten persistencia, `tests/helpers/mongo-replica-set.js` expone un helper que inicia y cierra un replica set temporal con `mongodb-memory-server`; así los tests HTTP que no usan MongoDB no descargan ni arrancan el binario innecesariamente. La primera prueba que use el helper puede tardar mientras se descarga MongoDB. Los headers `x-test-user-*` solo se aceptan cuando `NODE_ENV=test`.

## Estructura

```text
src/
  config/        Variables de entorno, MongoDB y CORS
  models/        Esquemas Mongoose compartidos y de negocio
  repositories/  Consultas y persistencia
  services/      Reglas de negocio
  controllers/   Adaptadores HTTP
  routes/        Rutas montadas bajo /api/v1
  validators/    Validación de parámetros y cuerpos
  middlewares/   Autenticación, autorización y errores
  utils/         Utilidades compartidas
  app.js         Configuración de Express para servidor y pruebas
  server.js      Conexión a MongoDB e inicio del servidor
tests/           Pruebas Jest + Supertest y MongoDB replica set
```

## Contrato de autenticación para la Persona 2

`src/middlewares/auth.js` fija las funciones públicas que deben usar las rutas:

```js
const { authenticate, authorize } = require('../middlewares/auth')

router.post('/', authenticate, authorize('events:create'), controller.create)
```

`authenticate` debe dejar `req.user` con esta forma, independientemente de cómo se resuelva la sesión:

```js
{ _id: 'id-del-usuario', role: 'organizer', permissions: ['events:create'] }
```

Hoy la implementación solo acepta identidad simulada mediante headers en pruebas. Fuera de `NODE_ENV=test`, esos headers se ignoran y el middleware responde `401`; por eso no habilita autenticación simulada en desarrollo o producción.

### Cómo ampliar autenticación, sesiones y administración

1. Ampliá `src/models/User.js` con los datos que requiere el contrato de identidad: `passwordHash` con selección excluida, estado de cuenta, campos OAuth, verificaciones y marcas de perfil. Agregá modelos de sesión/tokens en `src/models/` según el contrato. No devuelvas hashes ni tokens en respuestas.
2. Implementá la verificación de Bearer token y sesión en un servicio de autenticación, y reemplazá internamente `authenticate` en `src/middlewares/auth.js`. Conservá la firma `(req, res, next)` y el shape de `req.user`: así las rutas de negocio no necesitan cambiar.
3. Mantén `authorize(permiso)` como middleware de permisos efectivos; no dependas solo del rol. La Persona 2 puede añadir sus reglas y auditoría sin cambiar el contrato que consumen las rutas.
4. Añadí rutas/controllers/services/validators de identidad y administración en sus carpetas, y móntalos desde `src/routes/index.js` bajo el prefijo existente. No implementes reglas de eventos o reservas en el módulo de administración: consume los servicios de negocio correspondientes.
5. Añadí las variables reales de JWT, OAuth y sesiones a `.env.example` como nombres vacíos o valores demostrativos no secretos; guarda las credenciales reales solo en `.env`, que Git ignora.
6. Agregá pruebas de autenticación, permisos y sesión. El middleware de pruebas se podrá retirar cuando la autenticación real esté integrada.

## Errores HTTP

El middleware central responde siempre con `{ "code": "...", "message": "...", "details": null }` o con `details` por campo. `message` está en español y no se exponen trazas en respuestas de error 500.
