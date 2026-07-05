/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { execSync } from 'child_process';
import esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

try {
  console.log('[Build Runner]: Compiling React Frontend via Vite...');
  execSync('npx vite build', { stdio: 'inherit' });

  // Ensure the target directory exists
  const distDir = path.resolve(__dirname, 'dist');
  if (!fs.existsSync(distDir)) {
    fs.mkdirSync(distDir, { recursive: true });
  }

  console.log('[Build Runner]: Bundling Express Backend to CJS via Esbuild...');
  await esbuild.build({
    entryPoints: ['server.ts'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    packages: 'external',
    sourcemap: true,
    outfile: 'dist/server.cjs',
  });

  console.log('[Build Runner]: Bundling Electron main process to CJS via Esbuild...');
  await esbuild.build({
    entryPoints: ['src/electron/main.ts'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    packages: 'external',
    sourcemap: true,
    outfile: 'dist/main.cjs',
  });

  console.log('[Build Runner]: Bundling Electron preload process to CJS via Esbuild...');
  await esbuild.build({
    entryPoints: ['src/electron/preload.ts'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    packages: 'external',
    sourcemap: true,
    outfile: 'dist/preload.cjs',
  });

  console.log('[Build Runner]: Copying splash and error screen assets to dist/');
  fs.copyFileSync(
    path.resolve(__dirname, 'src/electron/splash.html'),
    path.resolve(__dirname, 'dist/splash.html')
  );
  fs.copyFileSync(
    path.resolve(__dirname, 'src/electron/error.html'),
    path.resolve(__dirname, 'dist/error.html')
  );

  console.log('[Build Runner]: Enterprise application bundle generated successfully.');
} catch (error) {
  console.error('[Build Runner]: Build compilation failed:', error);
  process.exit(1);
}
