import { defineConfig } from 'vite'

export default defineConfig({
  // Rutes relatives: la web funciona igual en un domini propi que a GitHub Pages.
  base: './',
  worker: { format: 'es' },
})
