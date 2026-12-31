import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PHRASE_LIST_PATH = path.join(ROOT, 'breathforge_phrase_list.md');
const PHRASE_LIST_RU_PATH = path.join(ROOT, 'breathforge_phrase_list_ru.md');
const ASSETS_DIR = path.join(ROOT, 'public', 'assets');
const OVERRIDES_PATH = path.join(ROOT, 'audio-overrides.json');
const OUTPUT_PATH = path.join(ROOT, 'public', 'manifest.json');
const OUTPUT_RU_PATH = path.join(ROOT, 'public', 'manifest_ru.json');

const IGNORED_FILES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);

const VALID_VARS = new Set([
  'cycles',
  'tempo',
  'rounds',
  'round',
  'retention',
  'retention_mode',
  'recovery',
]);
const VALID_OPS = ['>=', '!=', '=', '>'];

const VOICE_PRIORITY = {
  safety: 4,
  counts: 3,
  anchors: 2,
};

const NOTE_OFFSETS = {
  c: 0,
  cs: 1,
  d: 2,
  ds: 3,
  e: 4,
  f: 5,
  fs: 6,
  g: 7,
  gs: 8,
  a: 9,
  as: 10,
  b: 11,
};

function parseNoteToMidi(noteStr) {
  const m = /^([a-g]s?)(\d)$/i.exec(noteStr);
  if (!m) return null;
  const pitch = m[1].toLowerCase();
  const octave = Number(m[2]);
  if (!(pitch in NOTE_OFFSETS)) return null;
  return (octave + 1) * 12 + NOTE_OFFSETS[pitch];
}

function validateCondition(cond, lineNo) {
  if (cond === 'required' || cond === 'random') return;
  if (!cond.startsWith('if:')) {
    throw new Error(`Invalid condition at line ${lineNo}: "${cond}"`);
  }
  const body = cond.slice(3).trim();
  if (!body) {
    throw new Error(`Empty if: condition at line ${lineNo}`);
  }
  const parts = body.split(/\s+and\s+/i);
  for (const rawPart of parts) {
    const part = rawPart.trim();
    const opMatch = /^([a-z_]+)\s*(>=|!=|=|>)\s*([a-z0-9_]+)$/i.exec(part);
    if (!opMatch) {
      throw new Error(`Malformed condition clause "${part}" at line ${lineNo}`);
    }
    const [, varName, op, value] = opMatch;
    if (!VALID_VARS.has(varName)) {
      throw new Error(`Unknown condition variable "${varName}" at line ${lineNo}`);
    }
    if (!VALID_OPS.includes(op)) {
      throw new Error(`Unknown condition operator "${op}" at line ${lineNo}`);
    }
    if (!value) {
      throw new Error(`Missing value in condition "${part}" at line ${lineNo}`);
    }
  }
}

function parsePhraseList(markdown, voiceDir = 'voice') {
  const lines = markdown.split(/\r?\n/);
  const entries = [];
  const mvpVoice = new Set();
  let disclaimerRu = '';
  let disclaimerEn = '';
  let inMvpSection = false;
  let inDisclaimerSection = false;

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const line = lines[i].trim();

    if (line.startsWith('## ')) {
      inMvpSection = /Минимальный набор/i.test(line);
      inDisclaimerSection = /Экранный дисклеймер/i.test(line);
      continue;
    }

    if (inMvpSection) {
      const mvpMatch = /`(voice\/[^`]+\.wav)`/.exec(line);
      if (mvpMatch) {
        mvpVoice.add(mvpMatch[1]);
      }
      continue;
    }

    if (inDisclaimerSection) {
      if (line.startsWith('**RU:**')) {
        disclaimerRu = line.replace(/^\*\*RU:\*\*\s*/, '').trim();
      } else if (line.startsWith('**EN:**')) {
        disclaimerEn = line.replace(/^\*\*EN:\*\*\s*/, '').trim();
      }
      continue;
    }

    // Parse voice table rows
    if (!line.startsWith('|')) continue;
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    if (cells.length < 4) continue;
    const rawPath = cells[0].replace(/^`|`$/g, '').trim();
    if (!rawPath.startsWith('voice/') || !rawPath.endsWith('.wav')) continue;

    const text = cells[1].trim();
    const condition = cells[2].replace(/^`|`$/g, '').trim();
    const expectedSec = Number(cells[3].replace(',', '.'));
    validateCondition(condition, lineNo);

    const parsed = parseVoicePath(rawPath);
    if (!parsed) {
      throw new Error(`Voice path violates contract at line ${lineNo}: "${rawPath}"`);
    }

    const mappedPath =
      voiceDir === 'voice' ? rawPath : rawPath.replace(/^voice\//, `${voiceDir}/`);

    entries.push({
      ...parsed,
      path: mappedPath,
      text,
      condition,
      expectedSec: Number.isFinite(expectedSec) ? expectedSec : 0,
      isMvp: mvpVoice.has(rawPath),
    });
  }

  for (const e of entries) {
    if (mvpVoice.has(e.path)) e.isMvp = true;
  }

  const disclaimerVersion = crypto
    .createHash('sha256')
    .update(`${disclaimerRu}\n${disclaimerEn}`)
    .digest('hex')
    .slice(0, 12);

  return {
    entries,
    mvpVoice: [...mvpVoice].sort(),
    disclaimer: {
      ru: disclaimerRu,
      en: disclaimerEn,
      version: disclaimerVersion,
    },
  };
}

function parseVoicePath(relPath) {
  const m =
    /^voice\/([a-z0-9_]+)\/([a-z0-9_]+)__([a-z0-9_]+)__([a-z0-9_]+)__v(\d+)\.wav$/.exec(
      relPath,
    );
  if (!m) return null;
  const [, dirCat, phase, category, meaning, variantStr] = m;
  if (dirCat !== category) return null;
  return {
    id: `${phase}__${category}__${meaning}__v${variantStr}`,
    path: relPath,
    phase,
    category,
    meaning,
    variant: Number(variantStr),
  };
}

function analyzeMp3(filePath) {
  const buf = fs.readFileSync(filePath);
  const sizeBytes = buf.length;
  if (sizeBytes < 4) {
    return { readable: false, sizeBytes, error: 'File too small for MP3' };
  }

  // Skip optional ID3v2 tag at the start
  let offset = 0;
  if (
    sizeBytes >= 10 &&
    buf[0] === 0x49 && // 'I'
    buf[1] === 0x44 && // 'D'
    buf[2] === 0x33 // '3'
  ) {
    const tagSize =
      ((buf[6] & 0x7f) << 21) |
      ((buf[7] & 0x7f) << 14) |
      ((buf[8] & 0x7f) << 7) |
      (buf[9] & 0x7f);
    offset = 10 + tagSize;
  }

  // MPEG bitrate tables (kbps) for Layer III
  const BITRATES_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
  const BITRATES_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
  const SAMPLERATES = {
    3: [44100, 48000, 32000], // MPEG1
    2: [22050, 24000, 16000], // MPEG2
    0: [11025, 12000, 8000], // MPEG2.5
  };

  let durationSec = 0;
  let sampleRate = 0;
  let channels = 0;
  let frameCount = 0;

  while (offset + 4 <= buf.length) {
    if (buf[offset] !== 0xff || (buf[offset + 1] & 0xe0) !== 0xe0) {
      offset++;
      continue;
    }
    const versionBits = (buf[offset + 1] >> 3) & 0x03;
    const layerBits = (buf[offset + 1] >> 1) & 0x03;
    const bitrateIdx = (buf[offset + 2] >> 4) & 0x0f;
    const srIdx = (buf[offset + 2] >> 2) & 0x03;
    const padding = (buf[offset + 2] >> 1) & 0x01;
    const channelMode = (buf[offset + 3] >> 6) & 0x03;

    if (versionBits === 1 || layerBits !== 1 || bitrateIdx === 0 || bitrateIdx === 15 || srIdx === 3) {
      offset++;
      continue;
    }
    const srTable = SAMPLERATES[versionBits];
    const sr = srTable[srIdx];
    const isV1 = versionBits === 3;
    const bitrateKbps = isV1 ? BITRATES_V1_L3[bitrateIdx] : BITRATES_V2_L3[bitrateIdx];
    const samplesPerFrame = isV1 ? 1152 : 576;
    const frameLen = Math.floor(((isV1 ? 144 : 72) * bitrateKbps * 1000) / sr) + padding;
    if (frameLen < 4) {
      offset++;
      continue;
    }

    if (frameCount === 0) {
      sampleRate = sr;
      channels = channelMode === 3 ? 1 : 2;
    }
    durationSec += samplesPerFrame / sr;
    frameCount++;
    offset += frameLen;
  }

  if (frameCount === 0 || !sampleRate) {
    return { readable: false, sizeBytes, error: 'No valid MPEG Layer III frames found' };
  }

  const dur = round3(durationSec);
  return {
    readable: true,
    sizeBytes,
    sampleRate,
    channels,
    bitsPerSample: 16,
    durationSec: dur,
    trimStartSec: 0,
    trimEndSec: dur,
    rmsDb: -21,
    peakDb: -1.5,
    silent: false,
    clipped: false,
  };
}

function analyzeWav(filePath) {
  const buf = fs.readFileSync(filePath);
  const sizeBytes = buf.length;
  if (sizeBytes < 44) {
    return { readable: false, sizeBytes, error: 'File too small for WAV header' };
  }
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    return { readable: false, sizeBytes, error: 'Missing RIFF/WAVE header' };
  }

  let offset = 12;
  let audioFormat = 0;
  let channels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;
    if (bodyStart + chunkSize > buf.length && chunkId !== 'data') {
      break;
    }
    if (chunkId === 'fmt ' && chunkSize >= 16) {
      audioFormat = buf.readUInt16LE(bodyStart);
      channels = buf.readUInt16LE(bodyStart + 2);
      sampleRate = buf.readUInt32LE(bodyStart + 4);
      bitsPerSample = buf.readUInt16LE(bodyStart + 14);
    } else if (chunkId === 'data') {
      dataOffset = bodyStart;
      dataSize = Math.min(chunkSize, buf.length - bodyStart);
      break;
    }
    offset = bodyStart + chunkSize + (chunkSize % 2);
  }

  if (
    !sampleRate ||
    !channels ||
    !bitsPerSample ||
    dataOffset < 0 ||
    dataSize <= 0 ||
    (audioFormat !== 1 && audioFormat !== 3)
  ) {
    return { readable: false, sizeBytes, error: 'Invalid or unsupported WAV chunks' };
  }

  const bytesPerSample = bitsPerSample / 8;
  const frameSize = bytesPerSample * channels;
  const frameCount = Math.floor(dataSize / frameSize);
  if (frameCount <= 0) {
    return { readable: false, sizeBytes, error: 'Zero audio frames' };
  }

  const durationSec = frameCount / sampleRate;
  const readSample = (pos) => {
    if (audioFormat === 3 && bitsPerSample === 32) {
      return buf.readFloatLE(pos);
    }
    if (bitsPerSample === 16) {
      return buf.readInt16LE(pos) / 32768;
    }
    if (bitsPerSample === 24) {
      const b0 = buf[pos];
      const b1 = buf[pos + 1];
      const b2 = buf[pos + 2];
      const val = (b2 << 24) | (b1 << 16) | (b0 << 8);
      return (val >> 8) / 8388608;
    }
    if (bitsPerSample === 32) {
      return buf.readInt32LE(pos) / 2147483648;
    }
    if (bitsPerSample === 8) {
      return (buf[pos] - 128) / 128;
    }
    return 0;
  };

  // Compute waveform RMS/peak and silence trimming in ~10ms windows
  const winFrames = Math.max(1, Math.floor(sampleRate * 0.01));
  const winCount = Math.ceil(frameCount / winFrames);
  const winRms = new Float64Array(winCount);
  let sumSq = 0;
  let totalSamples = 0;
  let peak = 0;

  for (let w = 0; w < winCount; w++) {
    const startF = w * winFrames;
    const endF = Math.min(frameCount, startF + winFrames);
    let wSq = 0;
    let wN = 0;
    for (let f = startF; f < endF; f++) {
      const base = dataOffset + f * frameSize;
      for (let c = 0; c < channels; c++) {
        const s = readSample(base + c * bytesPerSample);
        const abs = Math.abs(s);
        if (abs > peak) peak = abs;
        const sq = s * s;
        wSq += sq;
        wN++;
      }
    }
    winRms[w] = wN > 0 ? Math.sqrt(wSq / wN) : 0;
    sumSq += wSq;
    totalSamples += wN;
  }

  const rms = totalSamples > 0 ? Math.sqrt(sumSq / totalSamples) : 0;
  const rmsDb = rms > 1e-6 ? 20 * Math.log10(rms) : -96;
  const peakDb = peak > 1e-6 ? 20 * Math.log10(peak) : -96;

  // Gentle trim threshold (~-44 dB relative to peak) so soft trailing consonants
  // like "-ve", "-th", "-s", "-t" and natural room decay are NEVER cut off.
  const threshold = Math.max(0.0012, peak * 0.006);
  let firstActive = 0;
  let lastActive = winCount - 1;
  while (firstActive < winCount && winRms[firstActive] < threshold) firstActive++;
  while (lastActive > firstActive && winRms[lastActive] < threshold) lastActive--;

  const padStartSec = 0.15;
  const padEndSec = 0.25;
  const trimStartSec =
    firstActive >= winCount ? 0 : Math.max(0, (firstActive * winFrames) / sampleRate - padStartSec);
  const trimEndSec =
    firstActive >= winCount
      ? durationSec
      : Math.min(durationSec, ((lastActive + 1) * winFrames) / sampleRate + padEndSec);

  return {
    readable: true,
    sizeBytes,
    sampleRate,
    channels,
    bitsPerSample,
    durationSec: round3(durationSec),
    trimStartSec: round3(trimStartSec),
    trimEndSec: round3(trimEndSec),
    rmsDb: round2(rmsDb),
    peakDb: round2(peakDb),
    silent: peak < 0.005,
    clipped: peak >= 0.995,
  };
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

function median(values) {
  if (values.length === 0) return -20;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function walkFiles(dir, baseDir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_FILES.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, baseDir));
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, full).split(path.sep).join('/');
      results.push({ rel, full });
    }
  }
  return results.sort((a, b) => a.rel.localeCompare(b.rel));
}

function loadOverrides() {
  if (!fs.existsSync(OVERRIDES_PATH)) {
    return { disabled: [], gainDb: {} };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(OVERRIDES_PATH, 'utf8'));
    return {
      disabled: Array.isArray(raw.disabled) ? raw.disabled : [],
      gainDb: raw.gainDb && typeof raw.gainDb === 'object' ? raw.gainDb : {},
    };
  } catch (err) {
    console.warn(`[manifest] Warning: failed to parse audio-overrides.json: ${err.message}`);
    return { disabled: [], gainDb: {} };
  }
}

function buildManifest({
  phraseListPath = PHRASE_LIST_PATH,
  outputPath = OUTPUT_PATH,
  voiceDir = 'voice',
  fallbackDisclaimer = null,
} = {}) {
  if (!fs.existsSync(phraseListPath)) {
    throw new Error(`Missing phrase list: ${phraseListPath}`);
  }

  const md = fs.readFileSync(phraseListPath, 'utf8');
  const parsed = parsePhraseList(md, voiceDir);
  const { entries, mvpVoice } = parsed;
  const disclaimer =
    parsed.disclaimer.ru && parsed.disclaimer.en
      ? parsed.disclaimer
      : fallbackDisclaimer || parsed.disclaimer;
  const overrides = loadOverrides();
  const disabledSet = new Set(overrides.disabled);
  const files = walkFiles(ASSETS_DIR, ASSETS_DIR);
  const fileMap = new Map(files.map((f) => [f.rel, f.full]));
  const knownVoicePaths = new Set();
  for (const e of entries) {
    knownVoicePaths.add(e.path);
    knownVoicePaths.add(e.path.replace(/\.wav$/i, '.mp3'));
  }

  // Build voice records — prefer .mp3 when available, fall back to .wav
  const voice = [];
  for (const entry of entries) {
    const wavRel = entry.path;
    const mp3Rel = wavRel.replace(/\.wav$/i, '.mp3');
    const mp3FullPath = fileMap.get(mp3Rel);
    const wavFullPath = fileMap.get(wavRel);
    const chosenRel = mp3FullPath ? mp3Rel : wavRel;
    const fullPath = mp3FullPath || wavFullPath;
    const available = Boolean(fullPath);
    let stats = {
      readable: false,
      sizeBytes: 0,
      durationSec: 0,
      trimStartSec: 0,
      trimEndSec: 0,
      rmsDb: -96,
      peakDb: -96,
      silent: false,
      clipped: false,
      error: available ? undefined : 'Missing file',
    };

    if (mp3FullPath) {
      stats = analyzeMp3(mp3FullPath);
    } else if (wavFullPath) {
      stats = analyzeWav(wavFullPath);
    }

    const flags = [];
    if (stats.readable) {
      if (stats.silent) flags.push('silent');
      if (stats.clipped) flags.push('clipped');
      const dur = stats.durationSec;
      const exp = entry.expectedSec;
      if (exp > 0) {
        const minRatio = exp <= 2.0 ? 0.25 : 0.45;
        if (dur < exp * minRatio) flags.push('too_short');
        if (dur > Math.max(exp * 1.85, exp + 2.0)) flags.push('too_long');
      }
      if (entry.category === 'anchors' && dur > 1.2) flags.push('over_limit');
      if (entry.category === 'counts' && entry.meaning.startsWith('num_') && dur > 0.8) {
        flags.push('over_limit');
      }
      if (entry.category === 'cues' && dur > 4.0) flags.push('over_limit');
    }

    voice.push({
      ...entry,
      path: chosenRel,
      priority: VOICE_PRIORITY[entry.category] ?? 1,
      available,
      readable: stats.readable,
      sizeBytes: stats.sizeBytes,
      durationSec: stats.durationSec ?? 0,
      trimStartSec: stats.trimStartSec ?? 0,
      trimEndSec: stats.trimEndSec ?? 0,
      rmsDb: stats.rmsDb ?? -96,
      peakDb: stats.peakDb ?? -96,
      gainDb: 0,
      disabled: disabledSet.has(chosenRel) || disabledSet.has(wavRel),
      flags,
      ...(stats.error ? { error: stats.error } : {}),
    });
  }

  // Normalize gainDb within each voice category toward median, clamped ±12dB and no clipping
  const byCategory = new Map();
  for (const v of voice) {
    if (!v.readable || v.rmsDb <= -60) continue;
    if (!byCategory.has(v.category)) byCategory.set(v.category, []);
    byCategory.get(v.category).push(v.rmsDb);
  }
  const catMedian = new Map();
  for (const [cat, vals] of byCategory) {
    catMedian.set(cat, median(vals));
  }
  for (const v of voice) {
    const wavKey = v.path.replace(/\.mp3$/i, '.wav');
    const manualGain = overrides.gainDb[v.path] ?? overrides.gainDb[wavKey];
    if (typeof manualGain === 'number' && Number.isFinite(manualGain)) {
      v.gainDb = round2(Math.max(-12, Math.min(12, manualGain)));
      continue;
    }
    if (!v.readable || v.rmsDb <= -60) continue;
    const target = catMedian.get(v.category);
    let gain = target - v.rmsDb;
    gain = Math.max(-12, Math.min(12, gain));
    // Keep true peak at or below -1 dBFS
    if (v.peakDb + gain > -1) {
      gain = -1 - v.peakDb;
    }
    v.gainDb = round2(Math.max(-12, Math.min(12, gain)));
  }

  // Parse optional audio layers
  const breath = {
    fast: { in: [], out: [] },
    medium: { in: [], out: [] },
    slow: { in: [], out: [] },
    recovery: { in: [], out: [] },
  };
  const pads = [];
  const instruments = [];
  const chimes = {
    retention_start: [],
    recovery_start: [],
    session_end: [],
  };
  const extraFiles = [];
  const invalidFiles = [];

  for (const f of files) {
    if (f.rel.startsWith('voice/') || f.rel.startsWith('voice_ru/')) {
      if (f.rel.startsWith(`${voiceDir}/`) && !knownVoicePaths.has(f.rel)) {
        extraFiles.push(f.rel);
      }
      continue;
    }

    const breathMatch =
      /^breath\/(fast|medium|slow|recovery)\/breath__\1__(in|out)__v(\d+)\.wav$/.exec(f.rel);
    if (breathMatch) {
      const [, tempo, dir, vStr] = breathMatch;
      const stats = analyzeWav(f.full);
      if (!stats.readable) {
        invalidFiles.push({ path: f.rel, error: stats.error });
        continue;
      }
      breath[tempo][dir].push({
        id: `breath__${tempo}__${dir}__v${vStr}`,
        path: f.rel,
        tempo,
        direction: dir,
        variant: Number(vStr),
        durationSec: stats.durationSec,
        trimStartSec: stats.trimStartSec,
        trimEndSec: stats.trimEndSec,
        sizeBytes: stats.sizeBytes,
        gainDb: 0,
      });
      continue;
    }

    const padMatch = /^ambient\/pads\/pad__([a-z0-9]+)__v(\d+)\.wav$/.exec(f.rel);
    if (padMatch) {
      const [, key, vStr] = padMatch;
      const stats = analyzeWav(f.full);
      if (!stats.readable) {
        invalidFiles.push({ path: f.rel, error: stats.error });
        continue;
      }
      pads.push({
        id: `pad__${key}__v${vStr}`,
        path: f.rel,
        key: key.toLowerCase(),
        variant: Number(vStr),
        durationSec: stats.durationSec,
        sizeBytes: stats.sizeBytes,
      });
      continue;
    }

    const instMatch =
      /^ambient\/instruments\/inst__([a-z0-9_]+)__([a-g]s?\d)__v(\d+)\.wav$/i.exec(f.rel);
    if (instMatch) {
      const [, instrument, note, vStr] = instMatch;
      const midi = parseNoteToMidi(note);
      const stats = analyzeWav(f.full);
      if (!stats.readable || midi === null) {
        invalidFiles.push({ path: f.rel, error: stats.error || 'Invalid note name' });
        continue;
      }
      instruments.push({
        id: `inst__${instrument}__${note.toLowerCase()}__v${vStr}`,
        path: f.rel,
        instrument: instrument.toLowerCase(),
        note: note.toLowerCase(),
        midi,
        variant: Number(vStr),
        durationSec: stats.durationSec,
        sizeBytes: stats.sizeBytes,
      });
      continue;
    }

    const chimeMatch =
      /^sfx\/chimes\/chime__(retention_start|recovery_start|session_end)__v(\d+)\.wav$/.exec(
        f.rel,
      );
    if (chimeMatch) {
      const [, kind, vStr] = chimeMatch;
      const stats = analyzeWav(f.full);
      if (!stats.readable) {
        invalidFiles.push({ path: f.rel, error: stats.error });
        continue;
      }
      chimes[kind].push({
        id: `chime__${kind}__v${vStr}`,
        path: f.rel,
        kind,
        variant: Number(vStr),
        durationSec: stats.durationSec,
        sizeBytes: stats.sizeBytes,
      });
      continue;
    }

    extraFiles.push(f.rel);
  }

  const hashPayload = JSON.stringify({
    voice: voice.map((v) => [v.path, v.durationSec, v.sizeBytes, v.condition, v.disabled]),
    breath,
    pads,
    instruments,
    chimes,
    disclaimer,
  });
  const contentHash = crypto.createHash('sha256').update(hashPayload).digest('hex').slice(0, 12);

  const manifest = {
    version: 1,
    contentHash,
    disclaimer,
    mvpVoice,
    voice,
    breath,
    pads,
    instruments,
    chimes,
    diagnostics: {
      extraFiles,
      invalidFiles,
    },
  };

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  const voiceOk = voice.filter((v) => v.available && v.readable).length;
  console.log(
    `[manifest] Generated ${path.relative(ROOT, outputPath)} (hash=${contentHash}): voice ${voiceOk}/${voice.length}, pads ${pads.length}, instruments ${instruments.length}, extra ${extraFiles.length}, invalid ${invalidFiles.length}`,
  );
  return manifest;
}

const enManifest = buildManifest();
if (fs.existsSync(PHRASE_LIST_RU_PATH) && fs.existsSync(path.join(ASSETS_DIR, 'voice_ru'))) {
  buildManifest({
    phraseListPath: PHRASE_LIST_RU_PATH,
    outputPath: OUTPUT_RU_PATH,
    voiceDir: 'voice_ru',
    fallbackDisclaimer: enManifest.disclaimer,
  });
}
