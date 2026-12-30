import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import tailwind from '@tailwindcss/vite'
export default defineConfig({
  plugins: [vue(), tailwind()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'codemirror',
              test: /[\\/]node_modules[\\/](@codemirror|style-mod|crelt|w3c-keyname)[\\/]/,
            },
            { name: 'lezer', priority: 10, test: /[\\/]node_modules[\\/]@lezer[\\/]/ },
            {
              name: 'markup',
              test: /[\\/]node_modules[\\/](markdown-it|entities|dompurify|linkify-it|uc.micro|mdurl)[\\/]/,
            },
            {
              name: 'vue-runtime',
              test: /[\\/]node_modules[\\/](vue|@vue|pinia|@vueuse|@intlify|vue-i18n)[\\/]/,
            },
          ],
        },
      },
    },
  },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    host: '127.0.0.1',
    port: 1420,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**', '**/.tools/**', '**/.pnpm-store/**'] },
  },
  clearScreen: false,
  test: { include: ['tests/**/*.test.ts'] },
})
