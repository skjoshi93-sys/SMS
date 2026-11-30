import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {resolveAutoVersionState} from './src/server/buildVersionTracker';

export default defineConfig(() => {
  const autoVersion = resolveAutoVersionState(__dirname);
  return {
    plugins: [react(), tailwindcss()],
    define: {
      __AUTO_APP_VERSION__: JSON.stringify(autoVersion.version),
      __AUTO_BUILD_DATE__: JSON.stringify(autoVersion.buildDate),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      allowedHosts: true as const,
      hmr: false,
      ws: false as const,
      watch: {
        ignored: [
          '**/data/**',
          '**/snapshots/**',
          '**/.git/**',
          '**/public/**',
          '**/*.json'
        ]
      },
    },
    preview: {
      allowedHosts: true as const,
    },
  };
});
