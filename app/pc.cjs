/** Fenster der PC-Version. Das Spiel liegt als normale Dateien daneben und braucht zum Spielen kein Internet, nur der Mehrspieler. */
const { app, BrowserWindow, net, protocol, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const FILES = path.join(__dirname, 'www');
// Eigene Adresse statt file://, sonst findet das Spiel seine Dateien nicht
protocol.registerSchemesAsPrivileged([{ scheme: 'spiel', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
// Laptops mit zwei Grafikkarten sollen die schnelle nehmen
app.commandLine.appendSwitch('force_high_performance_gpu');

app.whenReady().then(() => {
  protocol.handle('spiel', (request) => {
    const wanted = decodeURIComponent(new URL(request.url).pathname);
    const file = path.join(FILES, wanted === '/' ? 'index.html' : wanted);
    // Nichts außerhalb des Spielordners herausgeben
    if (!file.startsWith(FILES + path.sep)) return new Response('', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  const window = new BrowserWindow({
    width: 1600, height: 900, backgroundColor: '#060d11', autoHideMenuBar: true, fullscreen: !process.argv.includes('--fenster'),
    icon: path.join(__dirname, 'symbol.png'), webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.key !== 'F11') return;
    window.setFullScreen(!window.isFullScreen());
    event.preventDefault();
  });
  void window.loadURL('spiel://start/');
});
app.on('window-all-closed', () => app.quit());
