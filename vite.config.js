import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The /mvc prefix routes React API requests to the local ASP.NET project during development.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/mvc': {
        target: 'https://localhost:7251',
        changeOrigin: true,
        secure: false,
        rewrite: path => path.replace(/^\/mvc(?=\/|$)/, '')
      }
    }
  }
});
