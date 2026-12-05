import { formatSubtitleTimestamp, parseSrtCue, readSrtBlocks, SrtError } from './srt'

export const SRT_TO_WEBVTT_EXAMPLE = [
  '1\n00:00:01,250 --> 00:00:03,750\nResearch & development',
  '2\n00:00:04,000 --> 00:00:06,500\nFirst line\nSecond line',
].join('\n\n')

export function srtToWebVtt(source: string) {
  const cues = readSrtBlocks(source).map((block, index) => {
    const cue = parseSrtCue(block, index + 1)
    if (cue.end === cue.start) throw new SrtError('order', 'source', index + 1)
    return cue
  })
  // WebVTT requires cues in start-time order. Equal start times keep their source order.
  cues.sort((left, right) => left.start - right.start)
  const blocks = cues.map(({ start, end, text }) => {
    const payload = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    return `${formatSubtitleTimestamp(start, '.')} --> ${formatSubtitleTimestamp(end, '.')}\n${payload}`
  })
  return { output: `WEBVTT\n\n${blocks.join('\n\n')}\n`, count: cues.length }
}
