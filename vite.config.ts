import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// base './' ทำให้ build เปิดได้ทั้งบนโดเมนหลักและในโฟลเดอร์ย่อย (GitHub Pages)
export default defineConfig({
  base: './',
  define: { __VER__: JSON.stringify((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.GITHUB_RUN_NUMBER ?? ''), __SHA__: JSON.stringify(((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.GITHUB_SHA ?? 'local').slice(0, 7)), __BUILD__: JSON.stringify(new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 16).replace('T', ' ')) }, // เวลาไทยที่ build — ไว้ดูว่าเครื่องได้รุ่นล่าสุดแล้วหรือยัง
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'บัญชีคริสตจักร',
        short_name: 'บัญชีคริสตจักร',
        description: 'บันทึกรายรับ งบประมาณ การนับเงินวันอาทิตย์ ใบเบิกจ่าย และรายงานของคริสตจักร',
        lang: 'th',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#F9F8F5',
        theme_color: '#1A2B4C',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // cache เฉพาะตัวแอป ห้าม cache ข้อมูลบัญชี/รูปใบเสร็จ (ต้องมาจาก repo ข้อมูลเท่านั้น)
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        // ไฟล์หลักโตเกิน 2 MiB (ค่าเริ่มต้น) ทำให้ build ล้ม เพิ่มเพดานเป็น 6 MiB
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        // ไฟล์อ่านสลิป (OCR) ใหญ่ ไม่ใส่ในชุดโหลดแรก — เก็บแคชเมื่อใช้ครั้งแรก
        globIgnores: ['ocr/**'],
        navigateFallback: 'index.html',
        runtimeCaching: [{ urlPattern: ({ url }) => url.pathname.includes('/ocr/'), handler: 'CacheFirst', options: { cacheName: 'ocr-files', expiration: { maxEntries: 8 } } }],
      },
    }),
  ],
  test: { include: ['src/**/*.test.ts'] },
})
