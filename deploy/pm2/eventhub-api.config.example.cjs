// Configuración de PM2 para el BACKEND en la EC2 eventhub-backend.
//
// Copiar fuera del repositorio y arrancar:
//   cp ~/eventhub/deploy/pm2/eventhub-api.config.example.cjs ~/eventhub-api.config.cjs
//   pm2 start ~/eventhub-api.config.cjs
//   pm2 save                       # recordar el proceso
//   pm2 startup                    # arrancar solo al reiniciar el servidor (seguir la instrucción que imprime)
//
// Las variables (MongoDB, JWT, AWS, Google...) NO van aquí: el backend las lee de ~/eventhub/backend/.env.
// Ver backend/.env.example para la lista completa.

module.exports = {
  apps: [
    {
      name: 'eventhub-api',
      cwd: `${process.env.HOME}/eventhub/backend`,
      script: 'src/server.js',
      instances: 1,              // t3.micro: un solo proceso
      exec_mode: 'fork',
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
}
