// Copies the Angular production build into desktop/app so Electron can serve
// it locally. Run `npm run build` in ../frontend first.
const fs = require('fs');
const path = require('path');

const src = path.resolve(__dirname, '../../frontend/dist/frontend/browser');
const dest = path.resolve(__dirname, '../app');

if (!fs.existsSync(path.join(src, 'index.html'))) {
  console.error(`No se encontro el build de Angular en ${src}.`);
  console.error('Ejecuta primero: cd frontend && npm run build');
  process.exit(1);
}
fs.rmSync(dest, { recursive: true, force: true });
fs.cpSync(src, dest, { recursive: true });
console.log(`Frontend copiado a ${dest}`);
