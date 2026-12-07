import { describe, expect, it } from "vitest";
import {
  closeUpDepth,
  faceShade,
  finishAt,
  lastPageLands,
  pagePose,
  PERSPECTIVE,
  STRIPS,
  TIMELINE,
  zoomAt,
} from "@/components/intro/book-pose";

describe("pagePose: a turning page curls instead of swinging stiffly", () => {
  it("lies flat on the right at the start and flat on the left at the end", () => {
    expect(pagePose(0).absolute.every((a) => a === -0)).toBe(true);
    pagePose(1).absolute.forEach((a) => expect(a).toBeCloseTo(-180));
  });

  it("never dips through the pages below or past the left stack", () => {
    for (let p = 0; p <= 1.0001; p += 0.05) {
      for (const a of pagePose(p).absolute) {
        expect(a).toBeLessThanOrEqual(0);
        expect(a).toBeGreaterThanOrEqual(-180);
      }
    }
  });

  it("curls mid-turn: the outer edge runs ahead of the spine side", () => {
    const { absolute } = pagePose(0.4);
    for (let i = 1; i < absolute.length; i++) expect(absolute[i]).toBeLessThanOrEqual(absolute[i - 1]);
    expect(absolute[0] - absolute[STRIPS - 1]).toBeGreaterThan(20);
  });

  it("relative angles add up to the absolute ones (nested strips)", () => {
    const { absolute, relative } = pagePose(0.63);
    let sum = 0;
    relative.forEach((r, i) => {
      sum += r;
      expect(sum).toBeCloseTo(absolute[i]);
    });
  });

  it("moves smoothly: small steps in time give small steps in angle", () => {
    let previous = pagePose(0).absolute;
    for (let p = 0.01; p <= 1; p += 0.01) {
      const next = pagePose(p).absolute;
      next.forEach((a, i) => expect(Math.abs(a - previous[i])).toBeLessThan(8));
      previous = next;
    }
  });
});

describe("edgeShade: smooth light across the curl", () => {
  it("each strip's outer edge matches the next strip's spine-side edge", () => {
    const { edgeShade } = pagePose(0.45);
    for (let i = 0; i < edgeShade.length - 1; i++) expect(edgeShade[i][1]).toBeCloseTo(edgeShade[i + 1][0]);
  });
});

describe("faceShade: lit from above", () => {
  it("is lightest flat and darkest on edge", () => {
    expect(faceShade(0)).toBe(0);
    expect(faceShade(-180)).toBe(0);
    expect(faceShade(-90)).toBeCloseTo(0.55);
    expect(faceShade(-45)).toBeGreaterThan(0);
    expect(faceShade(-45)).toBeLessThan(faceShade(-80));
  });
});

describe("timeline", () => {
  it("opens, turns the pages, zooms and finishes in order, within 11 s", () => {
    expect(TIMELINE.open).toBeLessThan(TIMELINE.firstPage);
    expect(lastPageLands()).toBeLessThan(zoomAt());
    expect(zoomAt()).toBeLessThan(finishAt());
    expect(finishAt() + TIMELINE.fade).toBeLessThan(11_000);
  });
});

describe("closeUpDepth: the opening shot fills the screen with the page edges", () => {
  const magnification = (z: number, height: number) => PERSPECTIVE / (PERSPECTIVE - (z + height / 2));

  it("magnifies the edge to fill the screen height, on desktop and on a phone", () => {
    for (const [thickness, height, screen] of [
      [35, 442, 800],
      [16, 204, 844],
    ]) {
      const z = closeUpDepth(thickness, height, screen);
      expect(thickness * magnification(z, height)).toBeCloseTo(screen * 1.15, 0);
      expect(z + height / 2).toBeLessThan(PERSPECTIVE); // stays in front of the camera
    }
  });
});
