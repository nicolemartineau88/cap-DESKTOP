/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { app, BrowserWindow, ipcMain, Menu } from 'electron';
import path from 'path';
import { fork, spawn, ChildProcess } from 'child_process';
import axios from 'axios';
import fs from 'fs';

let expressProcess: ChildProcess | null = null;
let mainWindow: BrowserWindow | null = null;
let splashWindow: BrowserWindow | null = null;

const isPackaged = app.isPackaged;
const USER_DATA_PATH = app.whenReady().then(() => app.getPath('userData')).catch(() => process.cwd());

// Helper to get SETTINGS_PATH dynamically
function getSettingsPath() {
  const base = app.isReady() ? app.getPath('userData') : process.cwd();
  return path.resolve(base, 'settings.json');
}

/**
 * Loads previous window coordinates and state from the local configuration store.
 */
function getSavedWindowState() {
  try {
    const settingsPath = getSettingsPath();
    if (fs.existsSync(settingsPath)) {
      const rawData = fs.readFileSync(settingsPath, 'utf8');
      const parsed = JSON.parse(rawData);
      if (parsed.windowSize && parsed.windowPosition) {
        return {
          width: Number(parsed.windowSize.width) || 1200,
          height: Number(parsed.windowSize.height) || 800,
          x: typeof parsed.windowPosition.x === 'number' ? parsed.windowPosition.x : undefined,
          y: typeof parsed.windowPosition.y === 'number' ? parsed.windowPosition.y : undefined,
        };
      }
    }
  } catch (error) {
    console.error('[Electron]: Failed to load window geometry settings:', error);
  }
  return { width: 1200, height: 800, x: undefined, y: undefined };
}

/**
 * Saves current window coordinates and state back to the settings configuration store.
 */
function saveWindowState(width: number, height: number, x: number, y: number) {
  try {
    const settingsPath = getSettingsPath();
    const dataDir = path.dirname(settingsPath);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    let currentConfig: any = {};
    if (fs.existsSync(settingsPath)) {
      try {
        currentConfig = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      } catch (e) {
        currentConfig = {};
      }
    }

    currentConfig.windowSize = { width, height };
    currentConfig.windowPosition = { x, y };

    fs.writeFileSync(settingsPath, JSON.stringify(currentConfig, null, 2), 'utf8');
    console.log('[Electron]: Saved window layout geometry.');
  } catch (error) {
    console.error('[Electron]: Failed to write window geometry settings:', error);
  }
}

/**
 * Spawns the auxiliary Express backend server.
 */
function startExpressServer() {
  if (expressProcess) {
    try {
      console.log('[Electron]: Terminating pre-existing Express background process...');
      expressProcess.kill();
    } catch (e) {
      // ignore
    }
    expressProcess = null;
  }

  const isProd = app.isPackaged || process.env.NODE_ENV === 'production';
  let serverPath = '';

  if (isProd) {
    // In production, both main.cjs and server.cjs reside inside the dist/ folder.
    serverPath = path.join(__dirname, 'server.cjs');
    console.log(`[Electron]: Primary production server.cjs path (ASAR): ${serverPath}`);
    
    // Check if the file exists in ASAR; if not, fallback to app.asar.unpacked
    if (!fs.existsSync(serverPath)) {
      const unpackedPath = serverPath.replace('app.asar', 'app.asar.unpacked');
      console.log(`[Electron]: ASAR path not found. Falling back to unpacked path: ${unpackedPath}`);
      if (fs.existsSync(unpackedPath)) {
        serverPath = unpackedPath;
      }
    }
  } else {
    // In development, main.ts is at src/electron/main.ts, so we go up to the project root.
    serverPath = path.resolve(__dirname, '..', '..', 'server.ts');
    if (!fs.existsSync(serverPath)) {
      serverPath = path.resolve(__dirname, '..', 'server.ts');
    }
  }

  const userDataPath = app.getPath('userData');

  if (isProd) {
    console.log(`[Electron]: Spawning production backend process at: ${serverPath}`);
    try {
      expressProcess = fork(serverPath, [], {
        env: { NODE_ENV: 'production', USER_DATA_PATH: userDataPath, ...process.env },
      });

      expressProcess.on('error', (err: any) => {
        console.error(`[Electron]: Production Express process error: ${err.message}`, err);
        if (err.code === 'ENOENT' || err.code === 'EINVAL') {
          console.error(`[Electron]: Explicit production spawn failure code: ${err.code}`);
        }
      });
    } catch (err: any) {
      console.error(`[Electron]: Failed to fork production Express server: ${err.message}`);
    }
  } else {
    console.log(`[Electron]: Spawning development backend process at: ${serverPath}`);
    try {
      const isWin = process.platform === 'win32';
      const localTsxPath = path.resolve(process.cwd(), 'node_modules', '.bin', 'tsx');
      const localTsxWinPath = path.resolve(process.cwd(), 'node_modules', '.bin', 'tsx.cmd');
      const hasLocalTsx = fs.existsSync(localTsxPath) || (isWin && fs.existsSync(localTsxWinPath));

      if (isWin) {
        // Windows development process invocation (using spawn with shell for stability)
        const cmd = hasLocalTsx ? (fs.existsSync(localTsxWinPath) ? localTsxWinPath : localTsxPath) : 'npx';
        const args = hasLocalTsx ? [serverPath] : ['tsx', serverPath];

        console.log(`[Electron]: Windows Dev Spawn command: ${cmd} ${args.join(' ')}`);

        expressProcess = spawn(cmd, args, {
          shell: true,
          env: { USER_DATA_PATH: userDataPath, ...process.env },
          stdio: ['inherit', 'pipe', 'pipe']
        }) as any;
      } else {
        // Unix development process invocation
        const execPath = fs.existsSync(localTsxPath) ? localTsxPath : 'npx';
        const execArgv = !fs.existsSync(localTsxPath) ? ['tsx'] : [];

        console.log(`[Electron]: Unix Dev Fork: ${execPath} with argv: ${execArgv.join(' ')}`);

        expressProcess = fork(serverPath, [], {
          execPath,
          execArgv,
          env: { USER_DATA_PATH: userDataPath, ...process.env },
        });
      }

      if (expressProcess) {
        // Capture stdout/stderr stream from the spawned backend process to output inside electron main logs
        expressProcess.stdout?.on('data', (data) => {
          console.log(`[Express stdout]: ${data.toString().trim()}`);
        });

        expressProcess.stderr?.on('data', (data) => {
          console.error(`[Express stderr]: ${data.toString().trim()}`);
        });

        expressProcess.on('error', (err: any) => {
          console.error(`[Electron]: Dev Express process error: ${err.message}`, err);
          if (err.code === 'ENOENT') {
            console.error('[Electron]: Explicit development spawn failure caught (ENOENT): Executable script/command not found.');
          } else if (err.code === 'EINVAL') {
            console.error('[Electron]: Explicit development spawn failure caught (EINVAL): Invalid execution arguments.');
          }
        });
      }
    } catch (err: any) {
      console.error(`[Electron]: Failed to start development Express server: ${err.message}`);
    }
  }

  console.log(`[Electron]: Express backend server process started.`);
}

/**
 * Polls the backend health check endpoint until it starts returning HTTP 200.
 */
async function pollExpressHealth(maxAttempts = 30): Promise<boolean> {
  console.log(`[Electron]: Checking health on port 3000... Maximum attempts: ${maxAttempts}`);
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    console.log(`[Electron]: Health check attempt ${attempt}/${maxAttempts}...`);
    try {
      const response = await axios.get('http://localhost:3000/api/health', { timeout: 800 });
      if (response.status === 200 && response.data.status === 'healthy') {
        console.log('[Electron]: Express service successfully verified online!');
        return true;
      }
    } catch (err: any) {
      // Catch network refusal or timeout and proceed to next attempt
      console.log(`[Electron]: Health check attempt ${attempt} failed: ${err.message}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

/**
 * Renders the initial loading placeholder window.
 */
function showSplashScreen() {
  splashWindow = new BrowserWindow({
    width: 580,
    height: 380,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    center: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  splashWindow.loadFile(path.join(__dirname, 'splash.html'));
  console.log('[Electron]: Splash Screen displayed.');
}

/**
 * Creates the primary app container window.
 */
function createMainWindow() {
  const { width, height, x, y } = getSavedWindowState();

  mainWindow = new BrowserWindow({
    width,
    height,
    x,
    y,
    show: false, // Show only when loaded to avoid structural flash
    title: 'Blurt publisher',
    backgroundColor: '#0a0a0c', // Dark cosmic gray
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  mainWindow.loadURL('http://localhost:3000');

  mainWindow.once('ready-to-show', () => {
    console.log('[Electron]: Main window content received. Displaying main window...');
    if (splashWindow) {
      splashWindow.close();
      splashWindow = null;
    }
    mainWindow?.show();
    mainWindow?.focus();
    console.log('[Electron]: Main Window displayed.');
  });

  // Handle load failure natively to avoid a black or broken screen interface
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    console.error(`[Electron]: Web contents failed to load URL "${validatedURL}": ${errorDescription} (Code: ${errorCode})`);
    
    if (validatedURL.startsWith('http://localhost:3000')) {
      console.warn('[Electron]: Loading local error interface page as fallback.');
      if (splashWindow) {
        splashWindow.close();
        splashWindow = null;
      }
      mainWindow?.loadFile(path.join(__dirname, 'error.html'));
      mainWindow?.show();
    }
  });

  mainWindow.on('close', () => {
    if (mainWindow) {
      const bounds = mainWindow.getBounds();
      saveWindowState(bounds.width, bounds.height, bounds.x || 100, bounds.y || 100);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

/**
 * Configures the native application menu bar.
 * This is crucial for enabling default OS editing keyboard shortcuts 
 * (such as Copy, Paste, Cut, Undo, Redo, Select All) in Electron.
 */
function setupMenu() {
  const template: any[] = [
    ...(process.platform === 'darwin' ? [{
      label: app.name || 'Blurt publisher',
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    }] : []),
    {
      label: 'File',
      submenu: [
        process.platform === 'darwin' ? { role: 'close' } : { role: 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        ...(process.platform === 'darwin' ? [
          { role: 'pasteAndMatchStyle' },
          { role: 'delete' },
          { role: 'selectAll' },
          { type: 'separator' },
          {
            label: 'Speech',
            submenu: [
              { role: 'startSpeaking' },
              { role: 'stopSpeaking' }
            ]
          }
        ] : [
          { role: 'delete' },
          { type: 'separator' },
          { role: 'selectAll' }
        ])
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        ...(process.platform === 'darwin' ? [
          { type: 'separator' },
          { role: 'front' },
          { type: 'separator' },
          { role: 'window' }
        ] : [
          { role: 'close' }
        ])
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// App bootstrapping pipeline
app.whenReady().then(async () => {
  console.log('[Electron]: App whenReady event fired. Displaying splash window...');
  setupMenu();
  showSplashScreen();
  
  console.log('[Electron]: Starting local server process...');
  startExpressServer();

  console.log('[Electron]: Beginning server connection verification...');
  const isServerReady = await pollExpressHealth();
  
  if (isServerReady) {
    console.log('[Electron]: Backend verified healthy. Launching primary container window.');
    createMainWindow();
  } else {
    console.error('[Electron]: Backend failed to reply within deadline. Presenting local fallback screen...');
    if (splashWindow) {
      splashWindow.close();
      splashWindow = null;
    }

    const { width, height, x, y } = getSavedWindowState();
    mainWindow = new BrowserWindow({
      width,
      height,
      x,
      y,
      show: true,
      title: 'Blurt publisher - Server Error',
      backgroundColor: '#0a0a0c',
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        preload: path.join(__dirname, 'preload.cjs'),
      },
    });

    mainWindow.loadFile(path.join(__dirname, 'error.html'));
    console.log('[Electron]: Fallback error page loaded successfully.');
  }
});

// Register Electron IPC communication handler for retry
ipcMain.on('retry-server-start', async (event) => {
  console.log('[Electron IPC]: Retry triggered by user. Attempting re-bootstrap...');
  
  // Clean restart
  startExpressServer();
  
  const isServerReady = await pollExpressHealth(15);
  if (isServerReady) {
    console.log('[Electron IPC]: Backend successfully recovered! Navigating to site URL...');
    if (mainWindow) {
      mainWindow.loadURL('http://localhost:3000');
    } else {
      createMainWindow();
    }
  } else {
    console.error('[Electron IPC]: Retry backend verification failed.');
    if (mainWindow) {
      mainWindow.loadFile(path.join(__dirname, 'error.html'));
    }
  }
});

// App termination lifecycle handlers
app.on('window-all-closed', () => {
  if (expressProcess) {
    expressProcess.kill();
    console.log('[Electron]: Express backend process terminated.');
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createMainWindow();
  }
});
