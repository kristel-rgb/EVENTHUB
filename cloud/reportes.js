require('dotenv').config();
const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

const s3 = new S3Client({ region: process.env.AWS_REGION });

// Le pide a la Lambda (por API Gateway) que genere el reporte
// datos = { type, format, title, columns, rows }
async function generarReporte(datos) {
    const respuesta = await fetch(process.env.REPORTS_API_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': process.env.REPORTS_API_KEY
        },
        body: JSON.stringify(datos)
    });

    const resultado = await respuesta.json();

    if (!respuesta.ok) {
        throw new Error(resultado.message || 'No se pudo generar el reporte');
    }

    return resultado; // { s3Key, fileName }
}

// Link temporal para descargar el reporte (dura 15 minutos = 900 segundos)
async function linkDescarga(s3Key, fileName) {
    const command = new GetObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: s3Key,
        ResponseContentDisposition: `attachment; filename="${fileName}"`
    });

    return getSignedUrl(s3, command, { expiresIn: 900 });
}

module.exports = { generarReporte, linkDescarga };