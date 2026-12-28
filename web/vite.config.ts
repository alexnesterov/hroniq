import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'node:url'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // Новый service worker ждёт подтверждения: перезагрузка посреди ввода записи потеряла бы текст.
      registerType: 'prompt',
      // Манифест собирает плагин (manifest.webmanifest) и сам вставляет <link rel="manifest">.
      // MIME для .webmanifest регистрирует web/embed.go: Go его по умолчанию не знает.
      manifest: {
        id: '/',
        name: 'Hroniq',
        short_name: 'Hroniq',
        description: 'Персональный Bullet Journal',
        lang: 'ru',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#f7f3ea',
        theme_color: '#f7f3ea',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // apple-touch-icon не входит в манифест (его читает iOS при установке), но нужен в precache.
      includeAssets: ['apple-touch-icon.png'],
      workbox: {
        // Оболочка SPA: index.html и хэшированные JS/CSS/шрифты; манифест и иконки плагин добавит сам.
        globPatterns: ['**/*.{html,js,css,woff2}'],
        navigateFallback: 'index.html',
        // /api и /auth не кэшируем и не подменяем на index.html.
        navigateFallbackDenylist: [/^\/api\//, /^\/auth\//],
      },
    }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    proxy: {
      "/api": "http://localhost:8080",
      "/auth": "http://localhost:8080",
    },
  },
})
