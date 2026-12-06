const Reservation = require('../models/Reservation')

async function getSales(start, end, period) {
  const reservations = await Reservation.find({
    status: 'confirmed',
    createdAt: {
      $gte: start,
      $lt: end,
    },
  })

  const dayMs = 24 * 60 * 60 * 1000
  const interval = period === 7 ? 1 : period === 30 ? 5 : 7
  const series = []

  for (
    let time = start.getTime();
    time < end.getTime();
    time += interval * dayMs
  ) {
    const next = Math.min(
      time + interval * dayMs,
      end.getTime()
    )

    const items = reservations.filter(reservation => {
      const date = reservation.createdAt.getTime()
      return date >= time && date < next
    })

    series.push({
      start: new Date(time).toISOString(),
      tickets: items.reduce(
        (sum, item) => sum + item.quantity, 0
      ),
      revenue: items.reduce(
        (sum, item) => sum + item.total, 0
      ),
    })
  }

  return {
    reservations,
    series,
    tickets: reservations.reduce(
      (sum, item) => sum + item.quantity, 0
    ),
    revenue: reservations.reduce(
      (sum, item) => sum + item.total, 0
    ),
  }
}

module.exports = {
  getSales,
}