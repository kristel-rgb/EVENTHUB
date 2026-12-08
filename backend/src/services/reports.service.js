// Reportes CSV/PDF (API 2.19). Diseño de la Persona 4:
// Express junta y formatea los datos -> API Gateway -> Lambda arma el archivo y lo sube a S3 -> devuelve s3Key.
// La URL de descarga (firmada, 15 minutos) se genera en cada consulta; no se guarda.
const mongoose = require('mongoose')
const AppError = require('../utils/app-error')
const Event = require('../models/Event')
const Report = require('../models/Report')
const Reservation = require('../models/Reservation')
const User = require('../models/User')
const cloudReports = require('../../../cloud/reportes')
const { organizerScope } = require('../utils/organizer-scope')
const { formatDateCR, formatColones, reservationCode } = require('../utils/display')

const PROCESSING_LIMIT_MS = 2 * 60_000
const LINK_MINUTES = 15
const STATUS_TEXT = {
  confirmed: 'Confirmada', pending: 'Pago pendiente', cancelled: 'Cancelada', paid: 'Pagada', free: 'Gratis',
  published: 'Publicado', finished: 'Finalizado', draft: 'Borrador',
}
const text = value => STATUS_TEXT[value] || value

function fileNameOf(title, format) {
  const base = title.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `${base}.${format}`
}

async function reportView(report) {
  // Si se quedó "procesando" demasiado (por ejemplo, se reinició el servidor), se marca como fallido
  if (report.status === 'processing' && Date.now() - new Date(report.createdAt).getTime() > PROCESSING_LIMIT_MS) {
    report.status = 'failed'
    report.error = 'El reporte tardó demasiado.'
    await Report.updateOne({ _id: report._id, status: 'processing' }, { $set: { status: 'failed', error: report.error } })
  }
  const ready = report.status === 'ready'
  const fileName = fileNameOf(report.title, report.format)
  return {
    _id: String(report._id),
    type: report.type,
    format: report.format,
    title: report.title,
    status: report.status,
    createdAt: report.createdAt,
    url: ready ? await cloudReports.linkDescarga(report.s3Key, fileName) : null,
    fileName: ready ? fileName : null,
    expiresAt: ready ? new Date(Date.now() + LINK_MINUTES * 60_000).toISOString() : null,
  }
}

/** Filas ya formateadas (texto) que la Lambda solo tiene que dibujar */
async function rowsOf(report, scope) {
  if (report.type === 'event-reservations') {
    const event = await Event.findById(report.event).select('name date').lean()
    const reservations = await Reservation.find({ event: report.event }).sort({ createdAt: 1 }).lean()
    const users = await User.find({ _id: { $in: reservations.map(r => r.user) } }).select('name email').lean()
    const usersById = new Map(users.map(u => [String(u._id), u]))
    return {
      title: `Reservaciones · ${event.name} · ${formatDateCR(event.date)}`,
      columns: ['Reservación', 'Cliente', 'Correo', 'Tipo', 'Cantidad', 'Total', 'Estado', 'Pago', 'Comprada'],
      rows: reservations.map((r) => {
        const user = usersById.get(String(r.user)) || {}
        return [reservationCode(r._id), user.name || '', user.email || '', r.ticketTypeName, String(r.quantity),
          formatColones(r.total), text(r.status), text(r.paymentStatus), formatDateCR(r.createdAt)]
      }),
    }
  }

  const since = new Date(Date.now() - report.period * 86_400_000)
  const events = await Event.find({ ...(scope ? { organizer: scope } : {}), status: { $ne: 'draft' } })
    .select('name date status capacity').sort({ date: 1 }).lean()
  const totals = await Reservation.aggregate([
    { $match: { event: { $in: events.map(e => e._id) }, status: 'confirmed' } },
    {
      $group: {
        _id: '$event',
        sold: { $sum: '$quantity' },
        inPeriod: { $sum: { $cond: [{ $gte: ['$createdAt', since] }, '$quantity', 0] } },
        revenue: { $sum: '$total' },
      },
    },
  ])
  const byEvent = new Map(totals.map(t => [String(t._id), t]))
  return {
    title: `Resumen de eventos · últimos ${report.period} días de ventas`,
    columns: ['Evento', 'Fecha', 'Estado', 'Capacidad', 'Vendidas', 'Ocupación', 'Ventas del periodo', 'Ingresos totales'],
    rows: events.map((e) => {
      const t = byEvent.get(String(e._id)) || { sold: 0, inPeriod: 0, revenue: 0 }
      const occupancy = e.capacity ? Math.round((t.sold / e.capacity) * 100) : 0
      return [e.name, formatDateCR(e.date), text(e.status), String(e.capacity), String(t.sold), `${occupancy} %`,
        String(t.inPeriod), formatColones(t.revenue)]
    }),
  }
}

/** Corre aparte: no hace esperar al frontend (que consulta GET /reports/:id cada 1,5 s) */
async function generate(report, scope) {
  try {
    const data = await rowsOf(report, scope)
    const result = await cloudReports.generarReporte({ type: report.type, format: report.format, ...data })
    if (!result || !result.s3Key) throw new Error('La Lambda no devolvió la ruta del archivo.')
    await Report.updateOne({ _id: report._id }, { $set: { status: 'ready', s3Key: result.s3Key } })
  } catch (error) {
    console.error('No se pudo generar el reporte:', error.message)
    await Report.updateOne({ _id: report._id }, { $set: { status: 'failed', error: error.message.slice(0, 200) || 'Error' } })
  }
}

async function create(input, user) {
  const scope = organizerScope(user, input.organizer)
  let title
  let event = null
  if (input.type === 'event-reservations') {
    event = mongoose.isObjectIdOrHexString(input.eventId)
      ? await Event.findOne({ _id: input.eventId, ...(scope ? { organizer: scope } : {}) }).select('name status').lean()
      : null
    if (!event || event.status === 'draft') throw new AppError(404, 'EVENT_NOT_FOUND', 'No se encontró el evento solicitado.')
    title = `Reservaciones de ${event.name}`
  } else {
    title = `Resumen de eventos (${input.period} días)`
  }
  const report = await Report.create({
    owner: user._id,
    type: input.type,
    format: input.format,
    event: event ? event._id : null,
    period: input.type === 'organizer-summary' ? input.period : null,
    title,
  })
  const pending = generate(report.toObject(), scope)
  if (process.env.NODE_ENV === 'test') await pending // en las pruebas se espera para revisar el resultado
  return reportView(report.toObject())
}

async function get(id, user) {
  const report = mongoose.isObjectIdOrHexString(id) ? await Report.findOne({ _id: id, owner: user._id }).lean() : null
  if (!report) throw new AppError(404, 'REPORT_NOT_FOUND', 'No encontramos ese reporte.')
  return reportView(report)
}

async function listMine(user) {
  const reports = await Report.find({ owner: user._id }).sort({ createdAt: -1 }).limit(10).lean()
  return Promise.all(reports.map(reportView))
}

module.exports = { create, get, listMine, fileNameOf }
