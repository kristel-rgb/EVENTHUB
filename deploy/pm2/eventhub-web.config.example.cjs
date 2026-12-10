// Configuración de PM2 para el FRONTEND (Nuxt) en la EC2 eventhub-frontend.
//
// Copiar fuera del repositorio, ajustar el dominio y arrancar:
//   cp ~/eventhub/deploy/pm2/eventhub-web.config.example.cjs ~/eventhub-web.config.cjs
//   nano ~/eventhub-web.config.cjs   # revisar NUXT_PUBLIC_API_BASE
//   pm2 start ~/eventhub-web.config.cjs
//   pm2 save && pm2 startup
//
// Antes hay que compilar: cd ~/eventhub/frontend && npm ci && npm run build
// (deploy/frontend.sh lo hace en cada actualización).

module.exports = {
  apps: [
    {
      name: 'eventhub-web',
      cwd: `${process.env.HOME}/eventhub/frontend`,
      script: '.output/server/index.mjs',
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        // Un solo dominio para sitio y API: CloudFront manda /api/* al backend.
        NUXT_PUBLIC_API_BASE: 'https://d27k4jvvrdzh1k.cloudfront.net/api/v1',
      },
    },
  ],
}
