const path = require('node:path')
const bcrypt = require('bcryptjs')
const dotenv = require('dotenv')
const mongoose = require('mongoose')

dotenv.config({ path: path.resolve(__dirname, '../.env') })

const Category = require('../src/models/Category')
const Event = require('../src/models/Event')
const EventUpdate = require('../src/models/EventUpdate')
const Report = require('../src/models/Report')
const Reservation = require('../src/models/Reservation')
const Review = require('../src/models/Review')
const Ticket = require('../src/models/Ticket')
const User = require('../src/models/User')
const { createQrValue } = require('../src/utils/ticket-qr')

const categoryData = [
  ['Conciertos', 'conciertos'],
  ['Comedia', 'comedia'],
  ['Teatro', 'teatro'],
  ['Gastronomía', 'gastronomia'],
  ['Tecnología', 'tecnologia'],
  ['Talleres', 'talleres'],
  ['Deportes', 'deportes'],
  ['Ferias', 'ferias'],
  ['Arte', 'arte'],
  ['Familia', 'familia'],
  ['Bienestar', 'bienestar'],
  ['Cine', 'cine'],
]

const eventNames = [
  'Festival de rock en Pedregal', 'Noche de comedia tica', 'Teatro bajo las estrellas',
  'Feria gastronómica de San José', 'Encuentro de innovación digital', 'Taller de fotografía urbana',
  'Final de fútbol en el Nacional', 'Feria de diseño independiente', 'Exposición de arte contemporáneo',
  'Día de actividades en familia', 'Jornada de yoga y bienestar', 'Cine al aire libre',
  'Concierto acústico en Jazz Café', 'Improvisación y risas', 'Obra: La casa de Bernarda Alba',
  'Sabores de Guanacaste', 'Festival de robótica', 'Taller de cerámica para principiantes',
  'Carrera recreativa de 5K', 'Feria del libro y la ilustración', 'Galería abierta de fotografía',
  'Ciencia divertida para niños', 'Festival de cocina costarricense', 'Ciclo de cine latinoamericano',
  'Orquesta sinfónica en el Teatro Nacional', 'Stand-up: Nuevas voces', 'Teatro musical en Escazú',
  'Mercado de productores locales', 'Conferencia de inteligencia artificial', 'Taller de pintura al óleo',
  'Torneo de voleibol de playa', 'Festival de arte público', 'Concierto de música tropical',
  'Comedia de medianoche', 'Danza contemporánea', 'Ruta de café y chocolate',
  'Feria de ciencia y tecnología', 'Taller de cocina vegetariana', 'Caminata por la naturaleza',
  'Festival de cortometrajes', 'Concierto de jazz en vivo', 'Encuentro de narración oral',
  'Feria cultural de fin de semana',
]

const venues = [
  ['Centro de Eventos Pedregal', 'Belén', 'Heredia'],
  ['Teatro Nacional', 'San José', 'San José'],
  ['Parque Viva', 'La Guácima', 'Alajuela'],
  ['Jazz Café', 'San Pedro', 'San José'],
  ['Antigua Aduana', 'San José', 'San José'],
  ['Estadio Nacional', 'La Sabana', 'San José'],
  ['Centro Cultural de España', 'San José', 'San José'],
  ['Parque del Café', 'Heredia', 'Heredia'],
]

const eventStatuses = eventNames.map((_, index) => {
  if (index < 3) return 'finished'
  if (index < 7) return 'cancelled'
  if (index < 11) return 'draft'
  return 'published'
})

const permissionsByRole = {
  admin: ['users:read', 'users:update', 'categories:manage', 'events:manage', 'reservations:read:all', 'reviews:moderate', 'stats:read:all'],
  organizer: ['events:create', 'events:read:own', 'events:update:own', 'reservations:read:own-events', 'tickets:validate:own-events', 'stats:read:own'],
  attendee: ['profile:read:own', 'profile:update:own', 'reservations:create', 'reservations:read:own', 'tickets:read:own', 'reviews:create', 'reviews:update:own'],
}

function makeUser({ name, username, email, role, organizationName = null, accountType = null, passwordHash, profile = {} }) {
  const [firstName, ...lastParts] = name.split(' ')
  const lastName1 = lastParts.shift() || 'EventHub'
  const lastName2 = lastParts.join(' ') || ''
  return new User({
    name,
    username,
    firstName,
    lastName1,
    lastName2,
    email,
    role,
    organizationName,
    accountType,
    passwordHash,
    permissions: permissionsByRole[role],
    status: 'active',
    emailVerified: true,
    permissionOverrides: { granted: [], revoked: [] },
    ...profile,
  })
}

// Datos que pide la compra (perfil completo). Ficticios.
function demoProfile(index) {
  return {
    phone: `8${String(8000000 + index).padStart(7, '0')}`,
    idType: 'cedula',
    idNumber: String(110000000 + index),
    birthDate: '1995-04-10',
    address: { province: 'San José', canton: 'Montes de Oca', line: '' },
  }
}

function createSeedUsers({ adminUsername, adminEmail, adminHash, demoPasswordHash }) {
  return [
    makeUser({
      name: 'Administración EventHub',
      username: adminUsername,
      email: adminEmail,
      role: 'admin',
      passwordHash: adminHash,
    }),
    ...Array.from({ length: 5 }, (_, index) => makeUser({
      name: `Organizador ${index + 1}`,
      username: `organizador${index + 1}`,
      email: `organizador${index + 1}@example.com`,
      role: 'organizer',
      organizationName: `Producciones Ticas ${index + 1}`,
      accountType: 'organization',
      passwordHash: demoPasswordHash,
    })),
    ...Array.from({ length: 12 }, (_, index) => makeUser({
      name: `Cliente Ejemplo${index + 1}`,
      username: `cliente${String(index + 1).padStart(2, '0')}`,
      email: `cliente${index + 1}@example.com`,
      role: 'attendee',
      passwordHash: demoPasswordHash,
      profile: demoProfile(index + 1),
    })),
  ]
}

async function seed() {
  const mongoUri = process.env.MONGODB_URI
  const adminUsername = process.env.SEED_ADMIN_USERNAME
  const adminEmail = process.env.SEED_ADMIN_EMAIL
  const adminPassword = process.env.SEED_ADMIN_PASSWORD
  const demoPassword = process.env.SEED_USER_PASSWORD || 'Demo2026Test'
  if (!mongoUri) throw new Error('MONGODB_URI debe estar configurada en backend/.env.')
  if (!adminUsername || !adminEmail || !adminPassword) {
    throw new Error('Configura SEED_ADMIN_USERNAME, SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD en backend/.env.')
  }

  await mongoose.connect(mongoUri)
  try {
    const adminHash = await bcrypt.hash(adminPassword, 12)
    const demoPasswordHash = await bcrypt.hash(demoPassword, 12)
    const users = createSeedUsers({
      adminUsername,
      adminEmail,
      adminHash,
      demoPasswordHash,
    })

    await Promise.all([
      Ticket.deleteMany({}),
      Review.deleteMany({}),
      Reservation.deleteMany({}),
      EventUpdate.deleteMany({}),
      Report.deleteMany({}),
      Event.deleteMany({}),
      Category.deleteMany({}),
      User.deleteMany({}),
    ])

    const savedUsers = await User.insertMany(users)
    const organizers = savedUsers.slice(1, 6)
    const customers = savedUsers.slice(6)
    const categories = await Category.insertMany(categoryData.map(([name, slug], order) => ({
      name, slug, order,
    })))

    const now = new Date()
    const events = eventNames.map((name, index) => {
      const status = eventStatuses[index]
      const [venueName, city, province] = venues[index % venues.length]
      const date = new Date(now.getTime() + (status === 'finished' ? -45 + index : 20 + index) * 86400000)
      const ticketTypes = [
        { name: 'General', price: 10000 + index * 500, capacity: 100, available: 100 },
        { name: 'VIP', price: 25000 + index * 500, capacity: 20, available: 20 },
      ]

      return new Event({
        name,
        description: `${name} reúne a la comunidad para disfrutar una experiencia memorable en Costa Rica.`,
        summary: `Disfruta ${name.toLocaleLowerCase()} en un espacio seguro y accesible.`,
        category: categories[index % categories.length]._id,
        imageUrl: null,
        location: `${venueName}, ${city}`,
        venueName,
        address: `Entrada principal de ${venueName}`,
        city,
        province,
        date,
        endDate: new Date(date.getTime() + 3 * 60 * 60 * 1000),
        doorsOpenMinutes: 30,
        maxPerPurchase: 10,
        minAge: 0,
        accessibility: ['wheelchair', 'parking'],
        importantInfo: 'Presentar la entrada digital al ingresar.',
        contactEmail: `organizador${(index % organizers.length) + 1}@example.com`,
        contactPhone: '88881234',
        ticketTypes,
        cancellationPolicy: '48h',
        status,
        organizer: organizers[index % organizers.length]._id,
      })
    })

    const reservationDocs = []
    const ticketDocs = []
    let ticketNumber = 10000
    for (let eventIndex = 0; eventIndex < events.length; eventIndex += 1) {
      const event = events[eventIndex]
      const reservationCount = event.status === 'finished'
        ? customers.length
        : event.status === 'published' ? 3 : eventIndex === 3 ? 1 : 0
      for (let reservationIndex = 0; reservationIndex < reservationCount; reservationIndex += 1) {
        const quantity = event.status === 'finished' ? 1 : (reservationIndex % 2) + 1
        const customer = customers[(eventIndex + reservationIndex) % customers.length]
        const isCancelled = event.status === 'cancelled'
        const isPending = event.status === 'published' && eventIndex === 11 && reservationIndex === 0
        const ticketType = event.ticketTypes[0]
        if (!isCancelled) ticketType.available -= quantity
        const reservation = new Reservation({
          event: event._id,
          user: customer._id,
          quantity,
          ticketType: ticketType._id,
          ticketTypeName: ticketType.name,
          unitPrice: ticketType.price,
          total: ticketType.price * quantity,
          status: isCancelled ? 'cancelled' : isPending ? 'pending' : 'confirmed',
          paymentStatus: isPending ? 'pending' : ticketType.price === 0 ? 'free' : 'paid',
          paidAt: isPending ? null : now,
          expiresAt: null,
          cancelledAt: isCancelled ? now : null,
          cancelledBy: isCancelled ? 'organizer' : null,
        })
        reservationDocs.push(reservation)
        if (isPending) continue
        for (let ticketIndex = 0; ticketIndex < quantity; ticketIndex += 1) {
          const code = `EH-${ticketNumber++}`
          const used = event.status === 'finished' && eventIndex === 0 && reservationIndex === 0 && ticketIndex === 0
          const ticketId = new mongoose.Types.ObjectId()
          ticketDocs.push(new Ticket({
            _id: ticketId,
            code,
            reservation: reservation._id,
            event: event._id,
            user: customer._id,
            status: isCancelled ? 'cancelled' : used ? 'used' : 'active',
            usedAt: used ? now : null,
            validatedBy: used ? event.organizer : null,
            qrValue: createQrValue(ticketId),
          }))
        }
      }
    }

    await Event.insertMany(events)
    await Reservation.insertMany(reservationDocs)
    await Ticket.insertMany(ticketDocs)

    const finishedEvents = events.filter(event => event.status === 'finished')
    const reviews = finishedEvents.flatMap(event => customers.map((customer, index) => ({
      event: event._id,
      user: customer._id,
      rating: (index % 3) + 3,
      comment: `Una experiencia excelente en ${event.name}.`,
      hidden: false,
    })))
    await Review.insertMany(reviews)

    console.info(`Seed cargado: ${categories.length} categorías, ${users.length} usuarios, ${events.length} eventos, ${reservationDocs.length} reservas, ${ticketDocs.length} entradas y ${reviews.length} reseñas.`)
  } finally {
    await mongoose.disconnect()
  }
}

if (require.main === module) {
  seed().catch(error => {
    console.error('No se pudo completar el seed:', error.message)
    process.exitCode = 1
  })
}

module.exports = { createSeedUsers }
