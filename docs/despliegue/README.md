# Despliegue en AWS: cómo actualizar y evidencia

Este documento tiene dos partes:

1. **[Guía de actualización](#parte-1-guía-de-actualización)**: qué hacer cada vez que se sube un cambio a GitHub para que llegue al sitio publicado.
2. **[Evidencia del despliegue](#parte-2-evidencia-del-despliegue)**: cómo está montado, qué se verificó y las capturas.

Sitio publicado: **https://d27k4jvvrdzh1k.cloudfront.net**
Documentación de la API (Swagger): **https://d27k4jvvrdzh1k.cloudfront.net/api/docs**

> Aquí no hay contraseñas, llaves ni valores de `.env`. Esos datos viven solo en los servidores y se comparten en privado.

---

## Cómo está montado (resumen)

```mermaid
flowchart LR
    U["Persona usuaria<br/>(navegador)"] -->|HTTPS| CF["Amazon CloudFront<br/>d27k4jvvrdzh1k.cloudfront.net"]
    CF -->|"/api/* → puerto 4000"| BE["EC2 eventhub-backend<br/>Express + PM2"]
    CF -->|"todo lo demás → puerto 3000"| FE["EC2 eventhub-frontend<br/>Nuxt + PM2"]
    FE -->|"SSR: pide datos a /api"| CF
    BE --> DB[("MongoDB Atlas<br/>Cluster0 · base eventhub")]
    BE --> S3[("S3<br/>archivos")]
    BE --> APIGW["API Gateway + Lambda<br/>reportes"]
    BE --> SES["SES<br/>correos"]
    L["Lambda de tareas<br/>(programadas)"] -->|"x-job-secret"| CF
```

- **Un solo dominio** (CloudFront) para el sitio y la API. Así las cookies de sesión son del mismo sitio y no hay problemas de CORS.
- **CloudFront** decide por la ruta: `/api/*` va al backend; todo lo demás va al frontend.
- **Nada se guarda en caché**: los dos comportamientos de CloudFront usan `CachingDisabled` y el backend además responde `Cache-Control: no-store` (ver [incidente del 7 de diciembre](#incidente-corregido-caché-de-cloudfront-en-api)).
- Los servidores solo aceptan tráfico de CloudFront en los puertos 3000 y 4000, y SSH (22) solo desde la IP de quien administra.

---

## Parte 1: guía de actualización

### La regla de oro

> **El código solo se cambia en GitHub. Los servidores solo hacen `git pull`.**

Nunca editen archivos de código directamente en el servidor (con `nano`, `vim`, etc.). Si lo hacen, el siguiente `git pull` falla o borra el cambio, y nadie del equipo sabe qué está corriendo. Los scripts de despliegue detienen la actualización si encuentran archivos modificados a mano.

Lo único que se edita en los servidores es lo que **no** está en Git:

| Servidor | Archivo | Qué tiene |
|---|---|---|
| backend | `~/eventhub/backend/.env` | conexión a MongoDB, secretos JWT, QR, AWS, Google, etc. |
| frontend | `~/eventhub-web.config.cjs` | configuración de PM2 y `NUXT_PUBLIC_API_BASE` |

### ¿Por qué no se actualiza solo al hacer push?

Se podría automatizar con GitHub Actions, pero para este proyecto se decidió **actualizar a mano con un script** porque:

- SSH (puerto 22) solo está abierto para la IP de quien administra; abrirlo a GitHub sería abrirlo a internet.
- Automatizarlo exige guardar una llave de acceso a los servidores en GitHub.
- Un comando por servidor tarda 1 a 3 minutos y permite revisar el resultado antes de seguir.

### El flujo completo

```mermaid
flowchart TD
    A["1. Trabajar en una rama<br/>feature/... o fix/..."] --> B["2. Probar en la PC<br/>backend: npm test<br/>frontend: npm run check"]
    B --> C["3. git push de la rama"]
    C --> D["4. Pull Request en GitHub<br/>revisión del equipo"]
    D --> E["5. Merge a main"]
    E --> F{"¿Qué cambió?"}
    F -->|"backend/ o cloud/"| G["6a. Actualizar BACKEND<br/>bash ~/eventhub/deploy/backend.sh"]
    F -->|"frontend/"| H["6b. Actualizar FRONTEND<br/>bash ~/eventhub/deploy/frontend.sh"]
    F -->|"los dos"| G
    G -->|"si también cambió frontend/"| H
    G --> I["7. Verificar en el sitio publicado"]
    H --> I
    F -->|"solo docs/ o README"| J["No hace falta desplegar"]
```

**Orden cuando cambian los dos: primero el backend, después el frontend.** El frontend nuevo puede usar una ruta nueva de la API; si se actualiza primero, esas pantallas fallarían hasta que llegue el backend.

### Paso 1. Trabajar en una rama (en la PC)

```powershell
cd C:\dev\progra_2\proyectofinal
git checkout main
git pull
git checkout -b fix/nombre-del-cambio
```

### Paso 2. Probar antes de subir (en la PC)

Backend:

```powershell
cd backend
npm test
```

Frontend (revisión de tipos, pruebas y compilación en un solo comando):

```powershell
cd frontend
npm run check
```

Si algo falla aquí, **no se sube**.

### Paso 3, 4 y 5. Subir, Pull Request y merge

```powershell
git add <archivos>
git commit -m "fix: descripción corta en inglés"
git push -u origin fix/nombre-del-cambio
```

En GitHub: **Compare & pull request** → otra persona del equipo revisa → **Merge pull request**.

> Antes de hacer `git add`, revisen con `git status` que no aparezcan `.env`, `contrasenaDB.txt`, `frontend/server/` (API de prueba) ni `frontend/app/pages/dev/`. Todos están en `.gitignore`, pero conviene mirar.

### Paso 6a. Actualizar el backend (en AWS)

Desde PowerShell, conectarse al servidor del backend (la IP elástica está en la consola de EC2, instancia `eventhub-backend`):

```powershell
ssh -i $HOME\.ssh\<llave>.pem ec2-user@<IP-elastica-backend>
```

Ya dentro del servidor:

```bash
bash ~/eventhub/deploy/backend.sh
```

El script hace todo y al final muestra `OK: http://localhost:4000/api/v1/health responde`. Si en el paso 4 aparece un **AVISO** de variables nuevas, agréguenlas al `.env`:

```bash
nano ~/eventhub/backend/.env
bash ~/eventhub/deploy/backend.sh
```

> **Nunca** corran `npm run seed` en el servidor: borra todos los datos y carga los de prueba.

### Paso 6b. Actualizar el frontend (en AWS)

```powershell
ssh -i $HOME\.ssh\<llave>.pem ec2-user@<IP-elastica-frontend>
```

```bash
bash ~/eventhub/deploy/frontend.sh
```

La compilación tarda 1 a 3 minutos. Al final muestra `OK: http://localhost:3000/ responde`.

Mientras compila, el sitio sigue funcionando con la versión anterior; solo hay unos segundos sin servicio en el reinicio.

### Paso 7. Verificar en el sitio publicado

| Qué abrir | Qué debe pasar |
|---|---|
| https://d27k4jvvrdzh1k.cloudfront.net/api/v1/health | `{"status":"ok"}` |
| https://d27k4jvvrdzh1k.cloudfront.net/api/docs | Swagger con todas las secciones |
| https://d27k4jvvrdzh1k.cloudfront.net/ | Portada con próximos eventos |
| `/buscar?categoria=conciertos` y **recargar con F5** | Solo eventos de esa categoría |
| Ingresar → Mis entradas → **recargar con F5** | Sigue la sesión y se ven las entradas |
| La pantalla que cambió en el Pull Request | Se ve el cambio nuevo |

Si se cambió algo de la API, revisen también que la respuesta tenga la cabecera `Cache-Control: no-store` (en el navegador: F12 → Red → la petición → Encabezados).

### Volver a la versión anterior (rollback)

Cada script guarda el commit que estaba corriendo y lo imprime al final. Si el cambio nuevo da problemas:

```bash
# backend
bash ~/eventhub/deploy/backend.sh $(cat ~/.eventhub-backend-anterior)

# frontend
bash ~/eventhub/deploy/frontend.sh $(cat ~/.eventhub-frontend-anterior)
```

Eso deja el servidor en la versión anterior. Después se arregla el error en GitHub (nueva rama → PR → merge) y se corre el script **sin** commit para volver a `main`:

```bash
bash ~/eventhub/deploy/backend.sh
```

### Comandos útiles en los servidores

```bash
pm2 status                       # ¿está corriendo? (online / errored)
pm2 logs eventhub-api --lines 50 # registro del backend
pm2 logs eventhub-web --lines 50 # registro del frontend
git -C ~/eventhub log --oneline -5   # qué versión está desplegada
curl -s localhost:4000/api/v1/health # el backend responde dentro del servidor
```

### Problemas comunes

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| El script dice "hay archivos modificados a mano" | Alguien editó código en el servidor | `git -C ~/eventhub diff` para ver qué; descartar con `git -C ~/eventhub checkout -- <archivo>` y hacer el cambio en GitHub |
| `fatal: Not possible to fast-forward` | Hay commits en el servidor que no están en GitHub | Igual que el anterior: el servidor nunca hace commits. `git -C ~/eventhub reset --hard origin/main` (pide confirmación al equipo antes) |
| `npm ci` termina en `Killed` en el frontend | Falta memoria al compilar | Revisar que la memoria swap esté activa: `free -h` debe mostrar *Swap* de 2 GB |
| La API no responde después de actualizar | Falta una variable nueva en `.env` o error de arranque | `pm2 logs eventhub-api --lines 50`; agregar la variable; o hacer rollback |
| El sitio muestra **502** o **504** | El servicio está caído o compilando | `pm2 status` en el servidor que corresponda |
| Datos viejos o filtros que no filtran | CloudFront guardando en caché | Revisar que ambos comportamientos usen `CachingDisabled`; crear una invalidación `/*` |
| `Permission denied (publickey)` al entrar por SSH | Llave o usuario equivocado | Usuario `ec2-user` y la llave `.pem` de la instancia |
| SSH se queda esperando | Cambió la IP de la casa | En el grupo de seguridad, editar la regla 22 → **My IP** |

---

## Parte 2: evidencia del despliegue

Fecha de despliegue y verificación: **7 de diciembre de 2026**.
Responsable del despliegue: Persona 1, en su propia cuenta de AWS.

### Recursos creados

| Recurso | Nombre / valor | Detalle |
|---|---|---|
| Región AWS | `us-east-2` (Ohio) | |
| EC2 backend | `eventhub-backend` | Amazon Linux 2023, `t3.micro`, IP elástica, Node 22 (nvm), PM2 `eventhub-api` en el puerto 4000, arranque automático con systemd |
| EC2 frontend | `eventhub-frontend` | Amazon Linux 2023, `t3.micro`, IP elástica, 2 GB de swap, PM2 `eventhub-web` en el puerto 3000, arranque automático con systemd |
| Grupo de seguridad backend | `eventhub-backend-sg` | 22 desde *My IP*; 4000 solo desde la lista de prefijos de CloudFront |
| Grupo de seguridad frontend | (del asistente de EC2) | 22 desde *My IP*; 3000 solo desde la lista de prefijos de CloudFront |
| CloudFront | `d27k4jvvrdzh1k.cloudfront.net` | HTTPS con certificado de CloudFront; HTTP redirige a HTTPS; sin WAF |
| Comportamiento `/api/*` | origen backend, puerto 4000 | `CachingDisabled` + `AllViewer`, todos los métodos |
| Comportamiento por defecto | origen frontend, puerto 3000 | `CachingDisabled` + `AllViewer` |
| Base de datos | MongoDB Atlas M0, `Cluster0`, base `eventhub` | usuario de aplicación con permiso `readWrite` solo sobre `eventhub` |
| Archivos | S3 `eventhub-kristel-archivos` | subida con URL firmada (Persona 4) |
| Reportes | API Gateway + Lambda | Persona 4 |

La lista de prefijos usada en los grupos de seguridad es la administrada por AWS `com.amazonaws.global.cloudfront.origin-facing`, así nadie puede saltarse CloudFront y llamar directo a los puertos 3000 o 4000.

### Configuración (solo nombres, sin valores)

Backend (`~/eventhub/backend/.env`):

| Variable | Para qué |
|---|---|
| `NODE_ENV`, `PORT` | `production`, `4000` |
| `MONGODB_URI` | conexión a Atlas (con `/eventhub` en la ruta) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `QR_SECRET`, `JOB_SECRET` | secretos generados con `openssl rand` en el servidor |
| `CORS_ORIGINS`, `FRONTEND_URL` | `https://d27k4jvvrdzh1k.cloudfront.net` |
| `TRUST_PROXY` | `1` (la API está detrás de CloudFront) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | inicio de sesión con Google |
| `S3_BUCKET`, `REPORTS_API_URL`, `REPORTS_API_KEY`, credenciales y región de AWS | servicios de Persona 4 |
| `SEED_ADMIN_*` | cuenta administradora inicial (solo en el servidor) |

Frontend (`~/eventhub-web.config.cjs`): `PORT=3000`, `NUXT_PUBLIC_API_BASE=https://d27k4jvvrdzh1k.cloudfront.net/api/v1`.

### Pasos que se siguieron (resumen)

1. Pruebas en la PC antes de desplegar: backend 186/186, frontend 78/78, revisión de tipos y compilación sin errores.
2. Base en MongoDB Atlas: clúster M0, usuario de aplicación, acceso de red.
3. EC2 backend: Node 22 con nvm, clonar el repo, `npm ci --omit=dev` en `cloud/` y `backend/`, `.env` con secretos generados en el servidor, carga inicial de datos (`npm run seed`, **una sola vez**), PM2 + systemd.
4. EC2 frontend: Node 22, swap de 2 GB, `npm ci` + `npm run build`, PM2 + systemd.
5. IPs elásticas para que las direcciones no cambien al reiniciar.
6. CloudFront con dos orígenes y dos comportamientos; reglas de los grupos de seguridad con la lista de prefijos de CloudFront.
7. `.env` del backend con el dominio de CloudFront (`CORS_ORIGINS`, `FRONTEND_URL`, `GOOGLE_CALLBACK_URL`) y `TRUST_PROXY=1`.

### Verificaciones realizadas

| # | Verificación | Resultado |
|---|---|---|
| 1 | `GET /api/v1/health` por CloudFront | `{"status":"ok"}` |
| 2 | Swagger en `/api/docs` por HTTPS | Carga completa con todas las secciones |
| 3 | Portada, búsqueda y detalle de evento | Cargan con los datos de Atlas |
| 4 | Diseño en celular (500 px) | Menú compacto y contenido en una columna |
| 5 | Ingresar, Mis entradas y recargar (F5) | La sesión sigue; se ven entradas con QR |
| 6 | Filtro por categoría con recarga (F5) | Muestra solo esa categoría (después del arreglo de caché) |
| 7 | Cabeceras de la API | `x-cache: Miss from cloudfront` en todas las rutas |
| 8 | Arranque automático | `pm2 startup` + `pm2 save` configurados en los dos servidores (prueba de reinicio pendiente: ver abajo) |
| 9 | Scripts `deploy/backend.sh` y `deploy/frontend.sh` | Probados en un servidor simulado: actualizar, rollback, volver a `main` y bloqueo por cambios hechos a mano |

### Incidente corregido: caché de CloudFront en `/api/*`

**Qué pasó.** Al tomar la evidencia se vio que `/buscar?categoria=conciertos` mostraba los 32 eventos en vez de 3 al abrir la página directamente. Las cabeceras de la API decían `x-cache: Hit from cloudfront` con `age: 884`: el comportamiento `/api/*` había quedado con una política de caché que **guarda respuestas y no toma en cuenta los parámetros** de la URL. Todas las búsquedas recibían la primera respuesta guardada.

**Por qué era grave.** Además de los filtros, una respuesta privada (por ejemplo `/me/tickets`) podría haber quedado guardada y entregarse a otra persona.

**Cómo se corrigió.**

1. En CloudFront, el comportamiento `/api/*` se cambió a `CachingDisabled` + `AllViewer`.
2. Invalidación `/*` para borrar lo guardado.
3. En el backend, todas las respuestas de `/api/v1` llevan `Cache-Control: no-store`, para que la API no se guarde en caché aunque alguien vuelva a configurar mal CloudFront (prueba automática: `backend/tests/cache-control.test.js`).

**Comprobación.** Después del cambio, todas las rutas responden `Miss from cloudfront`; `category=conciertos` → 3, `category=teatro` → 3, sin filtro → 32 (captura 07).

### Capturas del sitio publicado

| # | Captura | Qué muestra |
|---|---|---|
| 01 | ![API health](capturas/01-api-health.webp) | La API responde por CloudFront |
| 02 | ![Swagger](capturas/02-api-swagger.webp) | Documentación de la API publicada |
| 03 | ![Inicio](capturas/03-sitio-inicio.webp) | Portada del sitio |
| 04 | ![Buscar](capturas/04-sitio-buscar.webp) | Búsqueda con 32 eventos de la base en Atlas |
| 05 | ![Evento](capturas/05-sitio-evento.webp) | Detalle de un evento |
| 06 | ![Evento en celular](capturas/06-sitio-evento-movil.webp) | El mismo evento en celular |
| 07 | ![Filtro por categoría](capturas/07-sitio-filtro-categoria.webp) | Filtro por categoría funcionando después de corregir la caché |

### Capturas de la consola de AWS y Atlas

Estas las toma quien tiene acceso a las consolas. Guárdenlas en `docs/despliegue/capturas/` con estos nombres. **Antes de guardarlas, revisen que no se vea ningún correo, contraseña, cadena de conexión ni llave.**

| Archivo | Dónde | Qué debe verse |
|---|---|---|
| `10-ec2-instancias.png` | EC2 → Instances | Las dos instancias en *Running* con *2/2 checks passed* |
| `11-ec2-ips-elasticas.png` | EC2 → Elastic IPs | Las dos IPs asociadas a cada instancia |
| `12-sg-backend.png` | EC2 → Security Groups → `eventhub-backend-sg` → Inbound rules | 22 (My IP) y 4000 (lista de prefijos de CloudFront) |
| `13-sg-frontend.png` | Igual, grupo del frontend | 22 (My IP) y 3000 (lista de prefijos de CloudFront) |
| `14-cloudfront-general.png` | CloudFront → distribución → General | Dominio, estado *Enabled* |
| `15-cloudfront-origenes.png` | CloudFront → Origins | Los dos orígenes (puertos 3000 y 4000) |
| `16-cloudfront-comportamientos.png` | CloudFront → Behaviors | `/api/*` y *Default (\*)* con `CachingDisabled` |
| `17-pm2-backend.png` | SSH backend → `pm2 status` | `eventhub-api` en *online* |
| `18-pm2-frontend.png` | SSH frontend → `pm2 status` | `eventhub-web` en *online* |
| `19-deploy-script.png` | SSH → `bash ~/eventhub/deploy/backend.sh` | Salida terminando en `OK` |
| `20-atlas-cluster.png` | Atlas → Database → Clusters | `Cluster0` activo (M0) |
| `21-atlas-colecciones.png` | Atlas → Browse Collections | Base `eventhub` con sus colecciones |
| `22-atlas-acceso-red.png` | Atlas → Network Access | Reglas de acceso (sin mostrar la cadena de conexión) |

### Pendientes conocidos

- Probar el reinicio: en EC2, *Reboot instance* en cada servidor y, a los 2 minutos, revisar que el sitio y `/api/v1/health` respondan sin hacer nada más.
- Cerrar las reglas temporales de *My IP* para los puertos 3000 y 4000 en los grupos de seguridad (dejar solo la de CloudFront). SSH 22 se queda con *My IP*.
- Persona 4: configurar en la Lambda de tareas `BACKEND_URL` (dominio de CloudFront) y `JOB_SECRET`; CORS del bucket S3 para el dominio de CloudFront; salida de SES del modo *sandbox* si se van a enviar correos a cualquier dirección.
- Persona 2: agregar en Google Cloud el dominio de CloudFront como origen autorizado y `https://d27k4jvvrdzh1k.cloudfront.net/api/v1/auth/google/callback` como URI de redirección.
