import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // hls.js (~600 kB) is split into its own file and only downloaded when an HLS stream
  // starts playing, so it doesn't slow down the first page load.
  build: { chunkSizeWarningLimit: 700 },
  server: {
    port: 5173,
    // In development, forward /api calls to the Express server so the browser sees one origin
    // (no CORS setup needed). In production Express serves both, so the same URLs just work.
    proxy: {
      '/api': 'http://localhost:4000',
      '/images': 'http://localhost:4000', // artwork shipped with the server
      '/uploads': 'http://localhost:4000', // posters uploaded in the admin dashboard
    },
  },
});
