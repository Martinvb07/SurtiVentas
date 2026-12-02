// Persists the desktop app's settings (the central server URL) in the user's
// data folder, e.g. %APPDATA%/SurtiVentas/config.json on Windows.
const fs = require('fs');
const path = require('path');

function configPath(userDataDir) {
  return path.join(userDataDir, 'config.json');
}

function loadConfig(userDataDir) {
  try {
    return JSON.parse(fs.readFileSync(configPath(userDataDir), 'utf8'));
  } catch {
    return {};
  }
}

function saveConfig(userDataDir, config) {
  fs.mkdirSync(userDataDir, { recursive: true });
  fs.writeFileSync(configPath(userDataDir), JSON.stringify(config, null, 2));
}

/** Validates and normalizes the server URL typed by the user. Returns null if invalid. */
function normalizeServerUrl(input) {
  if (typeof input !== 'string') return null;
  let value = input.trim();
  if (!value) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    if (!/^https?:\/\//i.test(value)) return null;
  } else {
    value = `http://${value}`;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

module.exports = { loadConfig, saveConfig, normalizeServerUrl };
