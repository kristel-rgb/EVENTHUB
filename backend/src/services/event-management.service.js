const { EventEmitter } = require('events')
const AppError = require('../utils/app-error')
const repository = require('../repositories/event-management.repository')

const eventDomainEvents = new EventEmitter()

function notFound() {
  return new AppError(404, 'EVENT_NOT_FOUND', 'No se encontró el evento solicitado.')
}

function notDraft() {
  return new AppError(409, 'EVENT_NOT_DRAFT', 'Solo se pueden publicar eventos en borrador.')
}

function notDeletable() {
  return new AppError(409, 'EVENT_NOT_DELETABLE', 'Solo se pueden eliminar eventos en borrador.')
}

function incompleteEvent(details) {
  return new AppError(409, 'EVENT_INCOMPLETE', 'Completá los datos requeridos antes de publicar.', details)
}

async function findOwnedEvent(id, user) {
  const event = await repository.findEventById(id)
  if (!event || (user.role !== 'admin' && String(event.organizer) !== String(user._id))) {
    throw notFound()
  }
  return event
}

function makeOrganizerEvent(event) {
  const result = typeof event.toObject === 'function' ? event.toObject() : event
  const now = new Date()
  return {
    ...result,
    displayStatus: result.status === 'published' && result.date <= now ? 'finished' : result.status,
    reserved: result.reserved || 0,
    revenue: result.revenue || 0,
    attendees: result.attendees || 0,
    ticketTypes: (result.ticketTypes || []).map(ticketType => ({
      ...ticketType,
      sold: ticketType.capacity - ticketType.available,
    })),
  }
}

function toLocation(input) {
  return input.venueName && input.city ? `${input.venueName.trim()}, ${input.city.trim()}` : ''
}

function buildTicketTypes(types = []) {
  return types.map(type => {
    const ticketType = { name: type.name, price: type.price, capacity: type.capacity }
    if (type._id) ticketType._id = type._id
    ticketType.available = type.capacity
    return ticketType
  })
}

async function validateCategory(categoryId) {
  if (categoryId && !(await repository.findCategoryById(categoryId))) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Revisá los datos enviados.', {
      category: 'La categoría no existe.',
    })
  }
}

async function listOrganizerEvents(query, user) {
  return repository.listOrganizerEvents({
    ...query,
    userId: user._id,
    isAdmin: user.role === 'admin',
  })
}

async function createEvent(input, user) {
  await validateCategory(input.category)
  const values = {
    ...input,
    location: toLocation(input),
    ticketTypes: buildTicketTypes(input.ticketTypes),
    status: 'draft',
    organizer: user._id,
  }
  const event = await repository.createEvent(values)
  return makeOrganizerEvent(event)
}

function applyTicketTypeChanges(event, incomingTypes) {
  const oldTypes = new Map(event.ticketTypes.map(type => [String(type._id), type]))
  const submittedIds = new Set()
  const changes = {}

  const nextTypes = incomingTypes.map((inputType, index) => {
    const oldType = inputType._id ? oldTypes.get(String(inputType._id)) : null
    if (inputType._id && !oldType) {
      changes[`ticketTypes.${index}._id`] = 'El tipo de entrada no pertenece a este evento.'
      return inputType
    }

    if (!oldType) return { ...inputType, available: inputType.capacity }

    const typeId = String(oldType._id)
    submittedIds.add(typeId)
    const sold = oldType.capacity - oldType.available
    if (inputType.capacity < sold) {
      changes[`ticketTypes.${index}.capacity`] = 'No puede ser menor a la cantidad ya vendida.'
    }
    return {
      ...inputType,
      _id: oldType._id,
      available: inputType.capacity - sold,
    }
  })

  for (const [typeId, oldType] of oldTypes) {
    const sold = oldType.capacity - oldType.available
    if (sold > 0 && !submittedIds.has(typeId)) {
      changes.ticketTypes = 'No se puede quitar un tipo de entrada que ya tiene ventas.'
    }
  }

  if (Object.keys(changes).length) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Revisá los datos enviados.', changes)
  }
  return nextTypes
}

async function updateEvent(id, input, user) {
  const event = await findOwnedEvent(id, user)
  if (
    event.status === 'cancelled'
    || event.status === 'finished'
    || (event.status === 'published' && event.date <= new Date())
  ) {
    throw new AppError(409, 'EVENT_NOT_EDITABLE', 'Este evento ya no se puede editar.')
  }
  await validateCategory(input.category)

  const oldDate = event.date ? new Date(event.date).getTime() : null
  const oldVenue = [event.location, event.venueName, event.address, event.city, event.province].join('|')
  const changes = { ...input }
  if (input.ticketTypes) changes.ticketTypes = applyTicketTypeChanges(event, input.ticketTypes)
  if ('venueName' in changes || 'city' in changes) {
    changes.location = toLocation({ venueName: changes.venueName || event.venueName, city: changes.city || event.city })
  }
  for (const [field, value] of Object.entries(changes)) event.set(field, value)

  if (event.endDate && event.date && event.endDate <= event.date) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Revisá los datos enviados.', {
      endDate: 'Debe ser posterior a date.',
    })
  }
  await event.validate()

  const newDate = event.date ? new Date(event.date).getTime() : null
  const newVenue = [event.location, event.venueName, event.address, event.city, event.province].join('|')
  const fields = []
  if (oldDate !== newDate) fields.push('date')
  if (oldVenue !== newVenue) fields.push('venue')

  const savedEvent = await repository.saveEvent(event)
  if (savedEvent.status === 'published' && fields.length) {
    const fieldText = fields.length === 2 ? 'la fecha y el lugar' : fields[0] === 'date' ? 'la fecha' : 'el lugar'
    await repository.createEventUpdate({
      event: savedEvent._id,
      kind: 'changed',
      fields,
      message: `Cambió ${fieldText} del evento.`,
    })
  }
  return makeOrganizerEvent(savedEvent)
}

async function publishEvent(id, user) {
  const event = await findOwnedEvent(id, user)
  if (event.status !== 'draft') throw notDraft()

  event.status = 'published'
  const details = {}
  if (!event.date || event.date <= new Date()) {
    details.date = 'Debe ser una fecha futura.'
  }
  try {
    await event.validate()
  } catch (error) {
    if (error.name !== 'ValidationError') throw error
    for (const [field, validationError] of Object.entries(error.errors)) {
      details[field] = validationError.message
    }
  }
  if (Object.keys(details).length) throw incompleteEvent(details)

  return makeOrganizerEvent(await repository.saveEvent(event))
}

async function duplicateEvent(id, user) {
  const source = await findOwnedEvent(id, user)
  const suffix = ' (copia)'
  const name = `${source.name.slice(0, 120 - suffix.length).trimEnd()}${suffix}`
  const duplicate = await repository.createEvent({
    name,
    description: source.description,
    category: source.category,
    imageUrl: source.imageUrl,
    imageAlt: source.imageAlt,
    location: source.location,
    date: source.date,
    ticketTypes: source.ticketTypes.map(type => ({
      name: type.name,
      price: type.price,
      capacity: type.capacity,
      available: type.capacity,
    })),
    cancellationPolicy: source.cancellationPolicy,
    contactEmail: source.contactEmail,
    contactPhone: source.contactPhone,
    organizer: source.organizer,
    status: 'draft',
    summary: source.summary,
    venueName: source.venueName,
    address: source.address,
    city: source.city,
    province: source.province,
    endDate: source.endDate,
    doorsOpenMinutes: source.doorsOpenMinutes,
    maxPerPurchase: source.maxPerPurchase,
    minAge: source.minAge,
    accessibility: source.accessibility,
    importantInfo: source.importantInfo,
  })
  return makeOrganizerEvent(duplicate)
}

async function cancelEvent(id, user) {
  const cancellation = await repository.cancelPublishedEvent(
    id,
    user._id,
    user.role === 'admin',
  )
  eventDomainEvents.emit('event.cancelled', {
    eventId: String(cancellation.eventId),
    reservationIds: cancellation.reservationIds.map(reservationId => String(reservationId)),
  })
  const event = await repository.findEventWithCategoryById(id)
  return { event: makeOrganizerEvent(event), notified: 0 }
}

async function deleteDraftEvent(id, user) {
  const event = await findOwnedEvent(id, user)
  if (event.status !== 'draft') throw notDeletable()
  await repository.deleteEvent(event)
}

module.exports = {
  cancelEvent,
  createEvent,
  deleteDraftEvent,
  duplicateEvent,
  eventDomainEvents,
  listOrganizerEvents,
  publishEvent,
  updateEvent,
}
