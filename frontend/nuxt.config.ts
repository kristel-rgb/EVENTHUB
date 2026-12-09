// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: ['@pinia/nuxt',  '@nuxt/icon/module'],

  // Íconos: el sitio y la API comparten dominio en CloudFront, y todo lo que empieza con /api/ va al backend.
  // Por eso el servicio de íconos de Nuxt no puede vivir en /api/_nuxt_icon (daba 404).
  // - clientBundle.scan: los íconos que usa el código van dentro del sitio y no hace falta pedirlos.
  // - localApiEndpoint: si alguno falta, se pide a /_nuxt_icon, que sí llega al servidor de Nuxt.
  icon: {
    localApiEndpoint: '/_nuxt_icon',
    clientBundle: { scan: true },
  },
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  // Estilos globales: paleta, tipografías y clases base
  css: ['~/assets/css/main.css'],

  app: {
    head: {
      htmlAttrs: { lang: 'es' },
      titleTemplate: '%s · EventHub',
      meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
    },
  },

  // /eventos se movió a /buscar (el detalle sigue en /eventos/:id)
  routeRules: {
    '/eventos': { redirect: '/buscar' },
    // Páginas privadas: se arman en el navegador, que es el único que puede renovar la sesión
    // con la cookie protegida del backend (ver plugins/session.ts)
    '/mis-entradas': { ssr: false },
    '/perfil': { ssr: false },
    '/completar-perfil': { ssr: false },
    '/organizador': { ssr: false },
    '/organizador/**': { ssr: false },
    '/admin': { ssr: false },
    '/admin/**': { ssr: false },
  },

  // Variables públicas (se pueden sobrescribir con NUXT_PUBLIC_API_BASE en .env)
  runtimeConfig: {
    public: {
      apiBase: 'http://localhost:4000/api/v1',
    },
  },
})
