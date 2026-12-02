# SurtiVentas — app de escritorio (Windows)

Instalador `.exe` que abre SurtiVentas como un programa normal de Windows,
conectado al servidor central de la empresa.

## Cómo funciona

- El instalador trae la app web (Angular) adentro; no hay que abrir el navegador.
- Viene conectada a **`https://surtiventas.co`** (se define en `package.json` →
  `surtiventas.defaultServerUrl`). Para probar contra otro servidor (p. ej. uno en la red
  local) se cambia en **Archivo › Configurar servidor**.
- El asistente de instalación (en español) muestra bienvenida, **Términos y condiciones**
  (`build/terminos.txt`), carpeta de instalación y al final ofrece abrir la app y la
  **guía de uso** (`docs/guia.html`). Ambas también están en el menú **Ayuda**.
- **Se actualiza sola**: al abrirse revisa los Releases de GitHub; si hay una versión
  nueva la descarga y pregunta si reiniciar.
- Internamente levanta un servidor local en `127.0.0.1:47820` que sirve la app y
  reenvía `/api` y `/ws` al servidor central, así la app funciona igual que en la web.
- **Sin internet:** si el servidor no responde, la app lo ve como "sin conexión" y
  los pedidos quedan en cola en el PC; se envían solos cuando vuelve la conexión.
  Facturar sí necesita conexión, porque es lo que descuenta el stock real.

## Descargar el instalador

- Cada push a `main` genera el artefacto **SurtiVentas-instalador-windows** en
  GitHub Actions (workflow *CI, escritorio y Deploy a VPS*).
- Un tag `vX.Y.Z` (`git tag v1.0.0 && git push origin v1.0.0`) publica el `.exe`
  como **Release** descargable.

## Desarrollo local

```bash
cd frontend && npm ci && npm run build
cd ../desktop && npm ci
npm start          # abre la app
npm test           # pruebas del servidor local
npm run dist:win   # genera desktop/dist/SurtiVentas Setup X.Y.Z.exe (en Windows)
```
