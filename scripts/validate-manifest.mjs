import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'public', 'manifest.json');

const strict = process.argv.includes('--strict');

if (!fs.existsSync(MANIFEST_PATH)) {
  console.error('[audio:report] ERROR: public/manifest.json not found. Run `npm run manifest` first.');
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

const missing = manifest.voice.filter((v) => !v.available);
const unreadable = manifest.voice.filter((v) => v.available && !v.readable);
const flagged = manifest.voice.filter((v) => v.readable && v.flags.length > 0);
const overLimit = manifest.voice.filter((v) => v.flags.includes('over_limit'));
const tooShort = manifest.voice.filter((v) => v.flags.includes('too_short'));
const tooLong = manifest.voice.filter((v) => v.flags.includes('too_long'));
const silent = manifest.voice.filter((v) => v.flags.includes('silent'));
const clipped = manifest.voice.filter((v) => v.flags.includes('clipped'));

const mvpSet = new Set(manifest.mvpVoice || []);
const mvpMissing = manifest.voice.filter((v) => mvpSet.has(v.path) && (!v.available || !v.readable));

const breathCount = ['fast', 'medium', 'slow', 'recovery'].reduce(
  (acc, t) => acc + manifest.breath[t].in.length + manifest.breath[t].out.length,
  0,
);
const chimeCount =
  manifest.chimes.retention_start.length +
  manifest.chimes.recovery_start.length +
  manifest.chimes.session_end.length;

console.log('=== BreathForge Audio Report ===');
console.log(`Manifest v${manifest.version} (hash: ${manifest.contentHash})`);
console.log(`Voice:       ${manifest.voice.length - missing.length}/${manifest.voice.length} present, ${unreadable.length} unreadable`);
console.log(`MVP voice:   ${mvpSet.size - mvpMissing.length}/${mvpSet.size} ready`);
console.log(`Breath:      ${breathCount} files ${breathCount === 0 ? '(synth fallback active)' : ''}`);
console.log(`Pads:        ${manifest.pads.length} files ${manifest.pads.length === 0 ? '(synth fallback active)' : ''}`);
console.log(`Instruments: ${manifest.instruments.length} files ${manifest.instruments.length === 0 ? '(synth fallback active)' : ''}`);
console.log(`Chimes:      ${chimeCount} files ${chimeCount === 0 ? '(synth fallback active)' : ''}`);
console.log('');

if (missing.length > 0) {
  console.log(`WARNING: Missing voice files (${missing.length}):`);
  for (const v of missing.slice(0, 20)) console.log(`  - ${v.path}`);
  if (missing.length > 20) console.log(`  ... and ${missing.length - 20} more`);
}

if (unreadable.length > 0) {
  console.log(`ERROR: Unreadable voice files (${unreadable.length}):`);
  for (const v of unreadable) console.log(`  - ${v.path} (${v.error})`);
}

if (manifest.diagnostics.extraFiles.length > 0) {
  console.log(`WARNING: Extra files not in contract (${manifest.diagnostics.extraFiles.length}):`);
  for (const p of manifest.diagnostics.extraFiles) console.log(`  - ${p}`);
}

if (manifest.diagnostics.invalidFiles.length > 0) {
  console.log(`WARNING: Invalid optional audio files (${manifest.diagnostics.invalidFiles.length}):`);
  for (const f of manifest.diagnostics.invalidFiles) console.log(`  - ${f.path} (${f.error})`);
}

if (flagged.length > 0) {
  console.log('');
  console.log(`INFO: Voice files with quality flags (${flagged.length}):`);
  console.log(
    `  over_limit=${overLimit.length}, too_short=${tooShort.length}, too_long=${tooLong.length}, silent=${silent.length}, clipped=${clipped.length}`,
  );
  for (const v of flagged.slice(0, 15)) {
    console.log(
      `  - ${v.path}: actual=${v.durationSec.toFixed(2)}s expected=${v.expectedSec.toFixed(2)}s flags=[${v.flags.join(', ')}]`,
    );
  }
  if (flagged.length > 15) {
    console.log(`  ... and ${flagged.length - 15} more (inspect interactively at #audit)`);
  }
}

if (unreadable.length > 0 && strict) {
  process.exit(1);
}
if (strict && missing.length > 0) {
  process.exit(1);
}
