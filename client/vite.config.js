import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // In development, forward /api calls to the Express server so the browser sees one origin
    // (no CORS setup needed). In production Express serves both, so the same URLs just work.
    proxy: { '/api': 'http://localhost:4000' },
  },
});
