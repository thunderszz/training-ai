import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

// `npm run build` writes to ../frontend, which the backend serves on /app/.
// `npm run dev` opens the frontend with live updates and asks the backend running on 8794 for the data.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {outDir: '../frontend', emptyOutDir: true},
  server: {port: 8795, proxy: {'/api': 'http://127.0.0.1:8794', '/runs': 'http://127.0.0.1:8794'}}
});
