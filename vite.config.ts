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

function ensureDifficultyIntroVideoStaged(publicDir: string): void {
  const target = path.resolve(publicDir, 'assets/aistudio/casting_8a25877d.mp4');
  if (fs.existsSync(target) && fs.statSync(target).isFile() && fs.statSync(target).size > 0) {
    return;
  }
  const opening = path.resolve(publicDir, 'assets/intro/opening_cinematic.mp4');
  const openingSize =
    fs.existsSync(opening) && fs.statSync(opening).isFile() ? fs.statSync(opening).size : -1;
  const fallback = path.resolve(publicDir, 'assets/intro/difficulty_intro.mp4');
  if (
    fs.existsSync(fallback) &&
    fs.statSync(fallback).isFile() &&
    fs.statSync(fallback).size > 0 &&
    fs.statSync(fallback).size !== openingSize
  ) {
    fs.mkdirSync(path.dirname(target), {recursive: true});
    fs.copyFileSync(fallback, target);
  }
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      (() => {
        let resolvedOutDir = path.resolve(__dirname, 'dist');
        let shouldCopyPublicDir = true;
        return {
          name: 'verify-required-cinematic-videos',
          apply: 'build' as const,
          configResolved(config: {root: string; build: {outDir: string; copyPublicDir: boolean}}): void {
            resolvedOutDir = path.resolve(config.root, config.build.outDir);
            shouldCopyPublicDir = config.build.copyPublicDir !== false;
          },
          buildStart(): void {
            const publicDir = path.resolve(__dirname, 'public');
            ensureDifficultyIntroVideoStaged(publicDir);
            assertRequiredVideoAssets(publicDir, 'public');
          },
          closeBundle(error?: Error): void {
            if (error || !shouldCopyPublicDir || !fs.existsSync(resolvedOutDir)) {
              return;
            }
            assertRequiredVideoAssets(resolvedOutDir, path.basename(resolvedOutDir));
          },
        };
      })(),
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
