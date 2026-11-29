const { generarReporte, linkDescarga } = require('./reportes');

async function probar() {
    // 1. Pedir el reporte, como lo haría Express
    const { s3Key, fileName } = await generarReporte({
        type: 'event-reservations',
        format: 'pdf',
        title: 'Reservaciones de Noche de jazz',
        columns: ['Reservación', 'Cliente', 'Correo', 'Tipo', 'Cantidad', 'Total', 'Estado', 'Pago', 'Comprada'],
        rows: [
            ['R-1A2B', 'Andrea Vargas', 'a••••s@correo.cr', 'General', 2, '₡12 500', 'Confirmada', 'Pagado', '22/11/2026 18:00'],
            ['R-3C4D', 'José Mora', 'j••••a@correo.cr', 'VIP', 1, '₡25 000', 'Pendiente', 'Sin pagar', '23/11/2026 10:15']
        ]
    });
    console.log('Guardado en S3:', s3Key);

    // 2. Crear el link de descarga de 15 minutos
    const url = await linkDescarga(s3Key, fileName);
    console.log('Link de descarga (15 min):', url);
}

probar();