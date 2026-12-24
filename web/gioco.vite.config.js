import {defineConfig} from 'vite';

// `npm run gioco` writes the game to ../giochi/ufficio/. Inside the app the game runs in a sandboxed frame,
// where modules do not start: so it becomes a classic script, with the font inside too.
const classico = {name: 'script-classico', enforce: 'post', transformIndexHtml: h => {
  const s = h.match(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/); if (!s) return h;
  return h.replace(s[0], '').replace(/ crossorigin/g, '').replace('</body>', `<script src="${s[1]}"></script>\n</body>`);
}};
export default defineConfig({
  root: 'gioco', base: './', plugins: [classico],
  build: {outDir: '../../giochi/ufficio', emptyOutDir: true, assetsInlineLimit: 200000, assetsDir: '.', chunkSizeWarningLimit: 1500, modulePreload: false,
    rolldownOptions: {output: {format: 'iife', entryFileNames: 'gioco.js', assetFileNames: 'gioco[extname]'}}}
});
