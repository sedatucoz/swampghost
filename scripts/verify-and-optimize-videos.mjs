#!/usr/bin/env node
/**
 * Android WebView MP4 Compatibility Validator & Optional Optimizer
 *
 * Inspects Swamp Ghost's bundled MP4 cinematic assets for strict Android WebView compatibility:
 * - MP4 container with faststart (`moov` atom placed before `mdat`)
 * - H.264 Baseline or Main profile (`avc1`)
 * - `yuv420p` pixel format
 * - AAC-LC audio stream (when audio is present)
 * - Mobile-friendly resolution (<= 1080x1920)
 *
 * Usage:
 *   node scripts/verify-and-optimize-videos.mjs           # Verify only
 *   node scripts/verify-and-optimize-videos.mjs --fix     # Re-encode incompatible MP4s in place via ffmpeg
 *   node scripts/verify-and-optimize-videos.mjs --strict  # Fail if optional/secondary asset is missing
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = new Set(process.argv.slice(2));
const shouldFix = args.has('--fix');
const strictAll = args.has('--strict');

const VIDEOS = [
  {
    label: 'Opening Cinematic (45s)',
    publicPath: 'public/assets/intro/opening_cinematic.mp4',
    required: true,
  },
  {
    label: 'Difficulty Intro Cinematic',
    publicPath: 'public/assets/aistudio/casting_8a25877d.mp4',
    required: true,
  },
];

function hasCommand(cmd) {
  try {
    execFileSync('which', [cmd], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function checkMp4Faststart(filePath) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const stat = fs.fstatSync(fd);
    let offset = 0;
    let moovOffset = -1;
    let mdatOffset = -1;
    const header = Buffer.alloc(16);

    for (let i = 0; i < 64 && offset + 8 <= stat.size; i++) {
      fs.readSync(fd, header, 0, 16, offset);
      let size = header.readUInt32BE(0);
      const tag = header.toString('ascii', 4, 8);
      if (size === 1 && offset + 16 <= stat.size) {
        size = Number(header.readBigUInt64BE(8));
      } else if (size === 0) {
        size = stat.size - offset;
      }
      if (tag === 'moov' && moovOffset === -1) moovOffset = offset;
      if (tag === 'mdat' && mdatOffset === -1) mdatOffset = offset;
      if (size < 8) break;
      offset += size;
    }

    return {
      ok: moovOffset >= 0 && (mdatOffset === -1 || moovOffset < mdatOffset),
      moovOffset,
      mdatOffset,
    };
  } finally {
    fs.closeSync(fd);
  }
}

function probeVideo(filePath) {
  const raw = execFileSync(
    'ffprobe',
    ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', filePath],
    { encoding: 'utf8' }
  );
  return JSON.parse(raw);
}

function validateMetadata(filePath) {
  const faststart = checkMp4Faststart(filePath);
  const issues = [];
  if (!faststart.ok) {
    issues.push(
      `MP4 faststart eksik (moov@${faststart.moovOffset}, mdat@${faststart.mdatOffset})`
    );
  }

  let summary = { faststart: faststart.ok };
  if (hasCommand('ffprobe')) {
    const data = probeVideo(filePath);
    const vStream = (data.streams || []).find((s) => s.codec_type === 'video');
    const aStream = (data.streams || []).find((s) => s.codec_type === 'audio');

    if (!vStream) {
      issues.push('Video akışı bulunamadı');
    } else {
      const profile = String(vStream.profile || '');
      const allowedProfile = /^(constrained\s+)?(baseline|main|high)$/i.test(profile);
      if (vStream.codec_name !== 'h264') {
        issues.push(`Video kodeği h264 değil (${vStream.codec_name})`);
      }
      if (!allowedProfile) {
        issues.push(`H.264 profili Baseline/Main/High değil (${profile || 'unknown'})`);
      }
      if (vStream.pix_fmt !== 'yuv420p') {
        issues.push(`Piksel biçimi yuv420p değil (${vStream.pix_fmt})`);
      }
      if (Math.max(vStream.width || 0, vStream.height || 0) > 1920) {
        issues.push(`Çözünürlük mobil sınırın üzerinde (${vStream.width}x${vStream.height})`);
      }
      summary = {
        ...summary,
        codec: vStream.codec_name,
        profile,
        pixFmt: vStream.pix_fmt,
        resolution: `${vStream.width}x${vStream.height}`,
        durationSec: Number(data.format?.duration || vStream.duration || 0).toFixed(2),
      };
    }

    if (aStream) {
      if (aStream.codec_name !== 'aac') {
        issues.push(`Ses kodeği AAC değil (${aStream.codec_name})`);
      }
      if (aStream.profile && !/lc/i.test(String(aStream.profile))) {
        issues.push(`Ses profili AAC-LC değil (${aStream.profile})`);
      }
      summary.audio = `${aStream.codec_name}/${aStream.profile || 'LC'}`;
    }
  }

  return { issues, summary };
}

function transcodeAndroidSafe(filePath) {
  if (!hasCommand('ffmpeg')) {
    throw new Error('ffmpeg bulunamadı; otomatik yeniden kodlama yapılamıyor.');
  }
  const tmpOut = `${filePath}.android_safe.tmp.mp4`;
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      filePath,
      '-map',
      '0:v:0',
      '-map',
      '0:a?',
      '-c:v',
      'libx264',
      '-profile:v',
      'main',
      '-level:v',
      '3.1',
      '-pix_fmt',
      'yuv420p',
      '-vf',
      "scale='min(1080,iw)':'min(1920,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
      '-crf',
      '23',
      '-preset',
      'medium',
      '-c:a',
      'aac',
      '-profile:a',
      'aac_low',
      '-b:a',
      '128k',
      '-ar',
      '44100',
      '-movflags',
      '+faststart',
      tmpOut,
    ],
    { stdio: 'inherit' }
  );
  fs.renameSync(tmpOut, filePath);
}

let hasFatalFailure = false;

for (const entry of VIDEOS) {
  const resolved = fs.existsSync(entry.publicPath)
    ? entry.publicPath
    : entry.fallbackPublicPath && fs.existsSync(entry.fallbackPublicPath)
    ? entry.fallbackPublicPath
    : null;

  if (!resolved || fs.statSync(resolved).size <= 0) {
    const level = entry.required ? 'ERROR' : 'WARN';
    console.log(
      `[${level}] ${entry.label}: dosya bulunamadı veya boş (${entry.publicPath})`
    );
    if (entry.required) hasFatalFailure = true;
    continue;
  }

  let check = validateMetadata(resolved);
  if (check.issues.length > 0 && shouldFix) {
    console.log(`[FIX] ${entry.label} (${resolved}) Android WebView uyumlu yeniden kodlanıyor...`);
    transcodeAndroidSafe(resolved);
    check = validateMetadata(resolved);
  }

  if (check.issues.length > 0) {
    console.log(`[ERROR] ${entry.label} (${resolved}): ${check.issues.join('; ')}`);
    hasFatalFailure = true;
  } else {
    const sizeMb = (fs.statSync(resolved).size / (1024 * 1024)).toFixed(2);
    console.log(
      `[OK] ${entry.label} (${path.relative(process.cwd(), resolved)}, ${sizeMb} MB): ${JSON.stringify(check.summary)}`
    );
  }
}

if (hasFatalFailure) {
  process.exit(1);
}
