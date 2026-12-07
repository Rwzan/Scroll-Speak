/**
 * The geometry of the opening book, as pure functions (unit-tested).
 *
 * A turning page is a chain of narrow strips hinged along the spine side.
 * Each strip follows the same eased turn (0° → −180°), but strips further
 * from the spine run slightly ahead in the middle of the turn, so the page
 * curls like paper lifted by its edge instead of swinging like a board.
 */

/** Strips per turning page: more = smoother curl, more elements. */
export const STRIPS = 14;

/** How far the outer edge leads the spine side, mid-turn (fraction of the turn). */
export const CURL_LEAD = 0.32;

export const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);

/** Smooth start and finish. */
export const easeInOutSine = (t: number) => -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;

/** Quick start, gentle landing (for pages settling). */
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export type PagePose = {
  /** Absolute angle of each strip, degrees (0 = flat on the right, −180 = flat on the left). */
  absolute: number[];
  /** Angle of each strip relative to the previous one (what each nested strip applies). */
  relative: number[];
  /** Darkening of each strip's visible face, 0 (none) to 1. */
  shade: number[];
  /**
   * Darkening at each strip's spine-side and outer edge (the average with
   * its neighbour), so the light blends smoothly across the curl instead of
   * showing one flat band per strip.
   */
  edgeShade: [number, number][];
};

/**
 * Light comes from above the reader. A face is brightest lying flat and
 * darkest standing on edge; the reverse face shows once past vertical.
 */
export function faceShade(angleDeg: number): number {
  const flatness = Math.abs(Math.cos((angleDeg * Math.PI) / 180)); // 1 flat, 0 on edge
  return Number((0.55 * (1 - flatness)).toFixed(3));
}

/** The pose of a turning page at progress `p` (0 = flat on the right, 1 = flat on the left). */
export function pagePose(p: number, strips = STRIPS, lead = CURL_LEAD): PagePose {
  const t = clamp01(p);
  const bulge = Math.sin(Math.PI * t); // 0 at both ends: the page lies flat when it starts and lands
  const absolute = Array.from({ length: strips }, (_, i) => {
    const ahead = strips > 1 ? (lead * i) / (strips - 1) : 0;
    return -180 * easeInOutSine(t + ahead * bulge);
  });
  const relative = absolute.map((a, i) => (i === 0 ? a : a - absolute[i - 1]));
  const shade = absolute.map(faceShade);
  const edgeShade = absolute.map((a, i): [number, number] => [
    faceShade((a + (absolute[i - 1] ?? a)) / 2),
    faceShade((a + (absolute[i + 1] ?? a)) / 2),
  ]);
  return { absolute, relative, shade, edgeShade };
}

/** Timeline of the intro, in milliseconds from the start. */
export const TIMELINE = {
  pullBack: 500, // a moment on the close-up of the page edges, then the camera pulls back (CSS, 2.4 s)
  tilt: 3000, // the book tips over to show its cover
  open: 4300, // the cover opens and the book slides to centre
  coverDuration: 1500,
  firstPage: 5200, // the pages turn, and the book comes toward the reader
  pages: 7,
  pageEvery: 300,
  pageDuration: 1150,
  quote: 4800,
  /** After the last page lands. */
  zoomAfter: 900,
  finishAfterZoom: 650,
  fade: 1100,
} as const;

export function lastPageLands(): number {
  return TIMELINE.firstPage + (TIMELINE.pages - 1) * TIMELINE.pageEvery + TIMELINE.pageDuration;
}

export function zoomAt(): number {
  return lastPageLands() + TIMELINE.zoomAfter;
}

export function finishAt(): number {
  return zoomAt() + TIMELINE.finishAfterZoom;
}

/** The intro's CSS perspective (px). */
export const PERSPECTIVE = 1250;

/**
 * How far to bring the book toward the camera (px along z) so its page edges,
 * `thickness` px tall, fill `fill` × the screen height in the opening shot.
 * With perspective P, something at depth z looks P / (P − z) times bigger; the
 * foot of the book sits half the book's height (`height / 2`) in front of its
 * centre once it stands facing the camera.
 */
export function closeUpDepth(thickness: number, height: number, screenHeight: number, fill = 1.15): number {
  const magnify = Math.max((screenHeight * fill) / Math.max(thickness, 1), 1);
  return PERSPECTIVE * (1 - 1 / magnify) - height / 2;
}
