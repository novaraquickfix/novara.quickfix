import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    open: false,
  },
  optimizeDeps: {
    force: true,
    include: ['framer-motion', 'motion-dom', 'motion-utils', 'lucide-react', 'react-router-dom', 'zustand'],
  },
});
