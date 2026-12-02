import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build:demo` → dist-demo/index.html: one self-contained file with a mock backend
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'demo' ? [viteSingleFile()] : [])],
  resolve: mode === 'demo' ? {
    alias: [
      { find: /^pdfjs-dist\/build\/pdf\.worker\.min\.mjs\?url$/, replacement: '/src/demo/pdfStub.js' },
      { find: /^pdfjs-dist$/, replacement: '/src/demo/pdfStub.js' },
    ],
  } : {},
  build: mode === 'demo' ? { outDir: 'dist-demo', chunkSizeWarningLimit: 5000 } : { chunkSizeWarningLimit: 1500 },
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:4000' },
  },
}))
