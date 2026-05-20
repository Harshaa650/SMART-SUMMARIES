import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Speed up initial load by ensuring these are pre-bundled
    optimizeDeps: {
      include: [
        'react', 
        'react-dom', 
        '@supabase/supabase-js', 
        'lucide-react', 
        'chart.js', 
        'react-chartjs-2', 
        'react-markdown',
        'groq-sdk'
      ]
    },
    // Prevent excessive file watching
    watch: {
      ignored: ['**/fastapi-ai/**', '**/nestjs-backend/**', '**/dist/**', '**/node_modules/**']
    }
  },
  build: {
    // Smaller chunks for better loading
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react') || id.includes('lucide')) {
              return 'vendor';
            }
            if (id.includes('chart')) {
              return 'charts';
            }
            if (id.includes('groq') || id.includes('markdown')) {
              return 'ai';
            }
            return 'vendor';
          }
        }
      }
    }
  }
})
