
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  // Load env file based on `mode` in the current working directory.
  // Set the third parameter to '' to load all env regardless of the `VITE_` prefix.
  const env = loadEnv(mode, process.cwd(), '')
  
  const isDemo = mode === 'demo'
  return {
  // demo build uses relative paths so it can be opened from any folder or static host
  base: isDemo ? './' : '/',
  plugins: [
    react(),
  ],
  build: {
    outDir: isDemo ? 'dist-demo' : 'dist',
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'chakra-vendor': ['@chakra-ui/react', '@emotion/react', '@emotion/styled'],
          'chart-vendor': ['recharts'],
          'calendar-vendor': [
            '@fullcalendar/react',
            '@fullcalendar/daygrid',
            '@fullcalendar/timegrid',
            '@fullcalendar/interaction'
          ],
          'icons': ['@chakra-ui/icons', '@heroicons/react'],
        },
      },
    },
    chunkSizeWarningLimit: 1000,
    sourcemap: true,
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true,
      },
    },
  },
  optimizeDeps: {
    include: [
      'react', 
      'react-dom', 
      'react-router-dom', 
      '@chakra-ui/react',
      'recharts'
    ],
  },
  server: {
    host: '0.0.0.0',       // Listen on all network interfaces
    port: parseInt(env.VITE_PORT) || 5173,  // Use VITE_PORT from .env, fallback to 5173
    strictPort: true,
    https: false
  }
}})
