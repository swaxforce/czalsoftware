import { readFileSync, rmSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * Aynı koddan iki site çıkar (bkz. src/site.ts):
 *   npm run build       → ana site
 *   npm run build:stok  → stok sitesi (VITE_SITE=stok)
 */
const stok = process.env.VITE_SITE === 'stok'

/** Stok sitesi kendi sayfa başlığını (stok.html) kullanır; simülatör ve oda dosyaları ona girmez. */
const stokSitesi = (): Plugin => ({
  name: 'stok-sitesi',
  transformIndexHtml: { order: 'pre', handler: () => readFileSync(new URL('./stok.html', import.meta.url), 'utf8') },
  closeBundle() {
    for (const klasor of ['sim', 'oda']) {
      rmSync(new URL(`./dist/${klasor}`, import.meta.url), { recursive: true, force: true })
    }
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: stok ? [stokSitesi(), react()] : [react()],
})
