// Datos de prueba compartidos por las pruebas de reservaciones, entradas, reseñas y panel
const Category = require('../../src/models/Category')
const Event = require('../../src/models/Event')
const User = require('../../src/models/User')
const { getEffectivePermissions } = require('../../src/config/permissions')

let counter = 0

/** Encabezados de sesión de prueba (los entiende authenticate() con NODE_ENV=test) */
function asUser(user) {
  return {
    'x-test-user-id': String(user._id),
    'x-test-user-role': user.role,
    'x-test-user-permissions': getEffectivePermissions(user).join(','),
  }
}

async function createUser(role = 'attendee', overrides = {}) {
  counter += 1
  const username = `${role}${counter}`
  const complete = role === 'attendee' ? {
    phone: '88881234',
    idType: 'cedula',
    idNumber: String(100000000 + counter),
    birthDate: '1995-04-10',
    address: { province: 'Heredia', canton: 'Belén', line: '' },
  } : {}
  return User.create({
    name: `Persona ${counter}`,
    username,
    firstName: 'Persona',
    lastName1: `Apellido${counter}`,
    email: `${username}@example.com`,
    role,
    accountType: role === 'organizer' ? 'organization' : null,
    passwordHash: 'hash-de-prueba',
    ...complete,
    ...overrides,
  })
}

async function createCategory() {
  counter += 1
  return Category.create({ name: `Categoría ${counter}`, slug: `categoria-${counter}` })
}

/** Evento publicado con dos tipos de entrada: General y VIP */
async function createEvent(organizer, category, overrides = {}) {
  counter += 1
  const { ticketTypes, ...rest } = overrides
  return Event.create({
    name: `Evento ${counter}`,
    description: 'Una experiencia completa para probar reservaciones y entradas en EventHub.',
    summary: 'Evento de prueba.',
    category: category._id,
    location: 'Teatro de prueba, San José',
    venueName: 'Teatro de prueba',
    city: 'San José',
    province: 'San José',
    date: new Date(Date.now() + 10 * 86_400_000),
    contactEmail: 'contacto@example.com',
    cancellationPolicy: '48h',
    maxPerPurchase: 6,
    status: 'published',
    organizer: organizer._id,
    ticketTypes: ticketTypes || [
      { name: 'General', price: 10000, capacity: 50, available: 50 },
      { name: 'VIP', price: 25000, capacity: 10, available: 10 },
    ],
    ...rest,
  })
}

module.exports = { asUser, createCategory, createEvent, createUser }
