# Evidencias del proyecto

Índice de todas las evidencias pedidas en la entrega: dónde está cada una y, si falta, **quién la toma, cómo y con qué nombre de archivo**.

> **Antes de guardar cualquier captura:** revisar que no se vea ninguna contraseña, clave de AWS, secreto, cadena de conexión de MongoDB ni correo personal. Si aparece, recortarla o taparla.

Estado: ✅ lista · ⏳ falta tomarla

---

## 1. Capturas de funcionamiento ✅

| Dónde | Qué muestra |
|---|---|
| [`docs/despliegue/capturas/`](../despliegue/capturas/) | **Sitio publicado en AWS**: API, Swagger, inicio, búsqueda, detalle, celular y filtros (7 capturas) |
| [`docs/capturas/frontend/`](../capturas/frontend/) | **Todas las pantallas** por tipo de cuenta (sin cuenta, cliente, Google, organización, Super Admin), en escritorio y celular (44 capturas, tomadas con la API de prueba) |
| [`docs/evidence/backend-admin/`](../evidence/backend-admin/) | Panel del Super Admin con el backend real: cuentas, permisos, categorías, moderación, Swagger con autorización |

---

## 2. Correos enviados (Amazon SES)

| Estado | Archivo | Qué muestra |
|---|---|---|
| ✅ | [`docs/evidence/backend-admin/A05_SES_Send_Success.png`](../evidence/backend-admin/A05_SES_Send_Success.png) | Envío exitoso con SES (prueba local) |
| ✅ | [`docs/evidence/backend-admin/A05_SES_Email_Received.png`](../evidence/backend-admin/A05_SES_Email_Received.png) | Correo recibido en la bandeja |
| ✅ | [`correos/01-entradas-recibido.jpeg`](correos/01-entradas-recibido.jpeg) | Correo **"Tus entradas"** enviado por SES desde el sitio publicado al confirmar una compra (código de la entrada y enlace a Mis entradas) |
| ⏳ | `correos/02-log-envio.png` | Log del servidor con `POST .../resend 200` sin error de SES |
| ⏳ | `correos/03-verificacion-recibido.png` | Correo de **verificación de cuenta** al registrarse |
| ✅ | [`correos/04-recordatorio-recibido.jpeg`](correos/04-recordatorio-recibido.jpeg) | **Recordatorio** "Tu evento se acerca", enviado automáticamente por la tarea programada para un evento de las próximas 24 h |

**Cómo tomarlas (Persona 1, cuando SES tenga verificado el correo de prueba):**
1. En el servidor del backend: `pm2 logs eventhub-api --lines 0`.
2. En el sitio: **Mis entradas** → **Reenviar entradas** → captura del log (`02`) y del correo en la bandeja (`01`).
3. Registrar una cuenta nueva con un correo verificado en SES → captura del correo de verificación (`03`).

---

## 3. Reportes generados (Lambda + API Gateway + S3) ⏳

| Archivo | Quién | Qué muestra |
|---|---|---|
| `reportes/01-solicitar-reporte.png` | Persona 1 | Panel del organizador → **Descargar reporte** (o **Mis eventos** → menú del evento → **Descargar reporte**) |
| `reportes/02-reporte-csv.png` | Persona 1 | El CSV descargado abierto en Excel |
| `reportes/03-reporte-pdf.png` | Persona 1 | El PDF descargado |
| `reportes/04-s3-carpeta-reports.png` | Persona 4 | Bucket S3 → carpeta `reports/` con los archivos generados |
| `reportes/05-lambda-reportes-logs.png` | Persona 4 | CloudWatch de la Lambda de reportes con la línea `Reporte guardado: reports/...` |

---

## 4. Ejecución automática del cron job (EventBridge Scheduler + Lambda) ⏳

| Archivo | Quién | Qué muestra |
|---|---|---|
| `cron/01-eventbridge-programacion.png` | Persona 4 | EventBridge Scheduler → la programación activa y su frecuencia |
| `cron/02-lambda-tareas-logs.png` | Persona 4 | CloudWatch de `eventhub-tareas`: varias ejecuciones seguidas con `Tarea programada ejecutada` y `Eventos finalizados: N` |
| `cron/03-backend-recibe-tarea.png` | Persona 1 | Log del backend recibiendo la tarea |

✅ **Resultado de punta a punta:** el correo [`correos/04-recordatorio-recibido.jpeg`](correos/04-recordatorio-recibido.jpeg) lo generó la tarea programada (EventBridge → Lambda → `POST /internal/jobs/run` → SES). Nadie lo pidió a mano: es la prueba de que el cron job corre solo.

**Cómo tomar la `03` (Persona 1):** en el servidor del backend:
```bash
pm2 logs eventhub-api --lines 0 --timestamp | grep --line-buffered jobs/run
```
Esperar dos ejecuciones (salen solas según la frecuencia programada) y hacer la captura: se ven las dos líneas `POST /api/v1/internal/jobs/run 200` con su hora.

---

## 5. Almacenamiento en S3 ⏳

| Archivo | Quién | Qué muestra |
|---|---|---|
| `s3/01-bucket-carpetas.png` | Persona 4 | Bucket `eventhub-kristel-archivos` con las carpetas `events/` y `reports/` |
| `s3/02-imagen-subida.png` | Persona 4 | Dentro de `events/`: la imagen subida desde el sitio (nombre, tamaño, fecha) |
| `s3/03-politica-lectura.png` | Persona 4 | Política del bucket: lectura pública **solo** de `events/*` |
| `s3/04-evento-con-imagen.png` | Persona 1 | Evento en el sitio mostrando la imagen, con **F12 → Red** donde se ve que la imagen viene de `...s3.us-east-2.amazonaws.com/events/...` |

---

## 6. Pruebas automatizadas ✅

| Archivo | Qué muestra |
|---|---|
| [`pruebas/backend-jest.txt`](pruebas/backend-jest.txt) | Backend: **27 suites, 187 pruebas, todas pasan** (lista completa de cada prueba) |
| [`pruebas/frontend-vitest.txt`](pruebas/frontend-vitest.txt) | Frontend: **9 archivos, 78 pruebas, todas pasan**; revisión de tipos sin errores |
| [`docs/evidence/backend-admin/A09_Automated_Tests.png`](../evidence/backend-admin/A09_Automated_Tests.png) | Captura de una ejecución de pruebas del backend |

Para repetirlas:
```bash
cd backend && npm test          # 187 pruebas
cd frontend && npm run check    # tipos + 78 pruebas + compilación
```

---

## 7. Despliegue en AWS

La evidencia del despliegue (arquitectura, recursos, verificaciones, incidentes corregidos y capturas de consola pendientes) está en [`docs/despliegue/README.md`](../despliegue/README.md#parte-2-evidencia-del-despliegue).

---

## Dónde guardar las capturas nuevas

Dentro de esta carpeta, con los nombres de las tablas:

```
docs/evidencias/
├── correos/
├── reportes/
├── cron/
├── s3/
└── pruebas/
```

Persona 4 puede mandar sus capturas a Persona 1, o subirlas ella misma en una rama propia con un Pull Request.
