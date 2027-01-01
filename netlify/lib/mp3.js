/**
 * Checks that a stored file really is a complete MP3, reading only small parts of it.
 * Nothing is decoded, changed or played.
 */
const BITRATES = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
}
const SAMPLE_RATES = { 1: [44100, 48000, 32000], 2: [22050, 24000, 16000], 2.5: [11025, 12000, 8000] }
const CHUNK = 64 * 1024
const MAX_TAG = 12 * 1024 * 1024
export const MIN_SECONDS = 5
export const MAX_SECONDS = 15 * 60

/** An error whose message is safe to show. */
export class Mp3Error extends Error {}

/** One MPEG Layer III frame header, or null. */
function frameAt(bytes, at) {
  if (at + 4 > bytes.length || bytes[at] !== 0xff || (bytes[at + 1] & 0xe0) !== 0xe0) return null
  const version = { 0: 2.5, 2: 2, 3: 1 }[(bytes[at + 1] >> 3) & 3]
  if (!version || ((bytes[at + 1] >> 1) & 3) !== 1) return null
  const kbps = BITRATES[version === 1 ? 1 : 2][bytes[at + 2] >> 4]
  const rate = SAMPLE_RATES[version][(bytes[at + 2] >> 2) & 3]
  if (!kbps || !rate) return null
  const samples = version === 1 ? 1152 : 576
  const length = Math.floor((samples / 8) * kbps * 1000 / rate) + ((bytes[at + 2] >> 1) & 1)
  return { version, kbps, rate, samples, length, mono: bytes[at + 3] >> 6 === 3 }
}

/** The first place where several matching frames follow each other. A chance match can't. */
function firstFrame(bytes, wanted) {
  for (let at = 0; at < bytes.length - 4; at++) {
    const first = frameAt(bytes, at)
    if (!first || (wanted && (first.rate !== wanted.rate || first.version !== wanted.version))) continue
    let next = at
    let count = 0
    for (let frame = first; frame && frame.rate === first.rate && frame.version === first.version && count < 5; frame = frameAt(bytes, next)) {
      next += frame.length
      count++
    }
    if (count === 5) return { at, ...first }
  }
  return null
}

/** Frame and byte counts that most encoders put in the first frame. */
function encoderCounts(bytes, { at, version, mono }) {
  const start = at + 4 + (version === 1 ? (mono ? 17 : 32) : (mono ? 9 : 17))
  if (start + 16 > bytes.length || !['Xing', 'Info'].includes(bytes.toString('latin1', start, start + 4))) return {}
  const flags = bytes.readUInt32BE(start + 4)
  return {
    frames: flags & 1 ? bytes.readUInt32BE(start + 8) : null,
    size: flags & 2 ? bytes.readUInt32BE(start + (flags & 1 ? 12 : 8)) : null,
  }
}

/**
 * @param {number} size of the whole file
 * @param {(start: number, end: number) => Promise<Buffer>} read bytes from start up to, not including, end
 * @returns {Promise<{seconds: number}>}
 */
export async function checkMp3(size, read) {
  const part = (start) => read(start, Math.min(size, start + CHUNK))
  let start = 0
  let head = await part(0)
  if (head.toString('latin1', 0, 3) === 'ID3') {
    // The tag's own length, 7 bits to a byte. It can hold a large cover picture.
    const [a, b, c, d] = head.subarray(6, 10)
    if ([a, b, c, d].some((byte) => byte === undefined || byte > 127)) throw new Mp3Error('This MP3 is damaged. Export or download it again.')
    start = 10 + ((a << 21) | (b << 14) | (c << 7) | d) + (head[5] & 0x10 ? 10 : 0)
    if (start > MAX_TAG || start >= size) throw new Mp3Error('This MP3 is damaged or incomplete. Export or download it again.')
    head = await part(start)
  }
  const first = firstFrame(head)
  if (!first) throw new Mp3Error('This file is not an MP3, even if its name says so.')

  const audioSize = size - start - first.at
  const { frames, size: expected } = encoderCounts(head, first)
  if (expected && audioSize < expected * 0.98) throw new Mp3Error('This MP3 is incomplete. Export or download it again.')
  // The middle must be audio too, in the same format
  if (audioSize > CHUNK * 3 && !firstFrame(await part(start + first.at + Math.floor(audioSize / 2)), first)) {
    throw new Mp3Error('Part of this file is not MP3 audio. Export or download it again.')
  }
  const seconds = Math.round(frames ? frames * first.samples / first.rate : audioSize * 8 / (first.kbps * 1000))
  if (seconds < MIN_SECONDS || seconds > MAX_SECONDS) throw new Mp3Error('This MP3 is not the length of a song. Check that you chose the right file.')
  return { seconds }
}
