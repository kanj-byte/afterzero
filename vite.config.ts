import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

function copyGameAssetsPlugin(): Plugin {
  return {
    name: 'copy-game-assets',
    writeBundle() {
      const srcDir = path.resolve(process.cwd(), 'assets');
      const destDir = path.resolve(process.cwd(), 'dist', 'assets');
      if (fs.existsSync(srcDir)) {
        fs.cpSync(srcDir, destDir, { recursive: true });
      }
    },
  };
}

export default defineConfig({
  plugins: [copyGameAssetsPlugin()],
  resolve: {
    alias: {
      '@pillowfort/web-kit/platform': path.resolve(process.cwd(), 'src/lib/webKitPlatform.ts'),
      '@pillowfort/web-kit/audio': path.resolve(process.cwd(), 'src/lib/webKitAudio.ts'),
    },
  },
  build: {
    assetsDir: 'build-assets',
    target: 'es2022',
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    hmr: process.env.DISABLE_HMR !== 'true',
  },
});
