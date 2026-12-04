import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub project pages require a base path such as /cinemax-movies/.
// BASE_PATH is injected by the deploy workflow. Local dev stays at "/".
const basePath = process.env.BASE_PATH || '/'

export default defineConfig({
  base: basePath,
  plugins: [react()],
  build: {
    target: 'es2020',
    cssCodeSplit: true,
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          icons: ['lucide-react'],
        },
      },
    },
  },
})
