// Automatic updates from the GitHub Releases of the project (electron-updater).
// A new tag vX.Y.Z publishes the installer + latest.yml; installed apps pick it
// up on the next launch, download it in the background and ask to restart.
const { app, dialog } = require('electron');

function setupAutoUpdates(getWindow) {
  if (!app.isPackaged) return;
  let autoUpdater;
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch {
    return;
  }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-downloaded', async (info) => {
    const { response } = await dialog.showMessageBox(getWindow() || undefined, {
      type: 'info',
      buttons: ['Reiniciar y actualizar', 'Más tarde'],
      defaultId: 0,
      cancelId: 1,
      title: 'Actualización disponible',
      message: `SurtiVentas ${info.version} está lista para instalarse.`,
      detail: 'Si elige "Más tarde", se instalará automáticamente al cerrar SurtiVentas.\n'
        + 'Antes de reiniciar, asegúrese de que no haya pedidos pendientes por enviar.',
    });
    if (response === 0) autoUpdater.quitAndInstall();
  });
  // Without internet the check just fails silently; it retries on next launch.
  autoUpdater.on('error', () => {});
  autoUpdater.checkForUpdates().catch(() => {});
}

module.exports = { setupAutoUpdates };
