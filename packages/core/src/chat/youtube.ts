import type { VODUpload, VodDetail } from '../types';

/**
 * A long stream is often split into several YouTube uploads ("parts"). These helpers
 * convert between a position in the whole VOD and (part, offset in that part),
 * matching the website's YoutubeVod logic.
 */

/** Pick the uploads to play: live-recorded parts if any exist, otherwise the VOD uploads. */
export function youtubeParts(vod: Pick<VodDetail, 'vod_uploads'>, type?: 'live' | 'vod'): VODUpload[] {
  const useType = type ?? (vod.vod_uploads.some((u) => u.type === 'live') ? 'live' : 'vod');
  return vod.vod_uploads.filter((u) => u.type === useType).sort((a, b) => (a.part ?? 0) - (b.part ?? 0));
}

/** Seconds of chat before the first upload starts (VOD length minus uploaded length). */
export function youtubeChatDelay(vod: Pick<VodDetail, 'duration'>, parts: VODUpload[]): number {
  const uploaded = parts.reduce((sum, p) => sum + (p.duration ?? 0), 0);
  return Math.max(0, vod.duration - uploaded);
}

/** Whole-VOD seconds → which part (0-based index) and the offset inside it. */
export function locateInParts(parts: VODUpload[], seconds: number): { index: number; offset: number } {
  let remaining = Math.max(0, seconds);
  for (let i = 0; i < parts.length; i++) {
    const d = parts[i].duration;
    if (d !== null && d > remaining) return { index: i, offset: remaining };
    remaining -= d ?? 0;
  }
  // Past the end: start of the last part.
  return { index: Math.max(0, parts.length - 1), offset: 0 };
}

/** (part index, offset in part) → whole-VOD seconds. */
export function partTimeToVodTime(parts: VODUpload[], index: number, offset: number): number {
  let t = 0;
  for (let i = 0; i < index && i < parts.length; i++) t += parts[i].duration ?? 0;
  return t + offset;
}
