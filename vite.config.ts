import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

const REQUIRED_VIDEO_ASSETS = [
  'assets/intro/opening_cinematic.mp4',
  'assets/aistudio/casting_8a25877d.mp4',
] as const;

function assertRequiredVideoAssets(rootDir: string, stageLabel: string): void {
  const missing: string[] = [];
  for (const relPath of REQUIRED_VIDEO_ASSETS) {
    const fullPath = path.resolve(rootDir, relPath);
    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile() || fs.statSync(fullPath).size <= 0) {
      missing.push(path.relative(__dirname, fullPath));
    }
  }
  if (missing.length > 0) {
    throw new Error(
      `[SwampGhost] Zorunlu video dosyası eksik veya boş (${stageLabel}): ${missing.join(', ')}`
    );
  }
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'verify-required-cinematic-videos',
        apply: 'build',
        buildStart(): void {
          assertRequiredVideoAssets(path.resolve(__dirname, 'public'), 'public');
        },
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          assertRequiredVideoAssets(path.resolve(__dirname, 'dist'), 'dist');
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
