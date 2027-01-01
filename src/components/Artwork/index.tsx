"use client";

import { useEffect, useRef } from "react";
import { getReadingLine, onReadingLineChange } from "@/lib/reading";
import { GrainField, type Scene } from "./grain";
import { ARTWORKS, type ArtworkEntry } from "./scenes";

// How visible the pictures are. Each one surfaces when its part of the page
// is reached, then sinks back so that the text stays in front.
const LINE_OPACITY = 0.22;
const SOLID_OPACITY = 0.13;
const RESTING_SHARE = 0.5;
const SURFACE_SECONDS = 1.4;

const FRAME_MS = 33;
const SLOWEST_FRAME_MS = 100;

function distanceTo(element: Element, line: number) {
  const rect = element.getBoundingClientRect();
  return Math.max(rect.top - line, line - rect.bottom, 0);
}

function closest<T>(items: T[], distance: (item: T) => number) {
  let best: T | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const item of items) {
    const current = distance(item);
    if (current < bestDistance) {
      best = item;
      bestDistance = current;
    }
  }
  return best;
}

/** The picture for the link being read, within the chapter being read. */
function findArtwork(): ArtworkEntry | null {
  const line = getReadingLine();
  const footer = document.querySelector("main footer");
  const atEnd =
    window.scrollY + window.innerHeight >=
    document.documentElement.scrollHeight - 30;
  const articles = Array.from(document.querySelectorAll("main article"));
  const first = articles[0];
  if (!first || first.getBoundingClientRect().top > window.innerHeight * 0.6) {
    return null;
  }

  const chapter =
    atEnd && footer
      ? footer
      : closest(articles, (article) =>
          distanceTo(article.querySelector("p") ?? article, line),
        );
  const links = Array.from(chapter?.querySelectorAll("a") ?? []).flatMap(
    (element) => {
      const entry = ARTWORKS.find(({ link }) => element.href.includes(link));
      return entry ? [{ element, entry }] : [];
    },
  );
  return (
    closest(links, ({ element }) => distanceTo(element, line))?.entry ?? null
  );
}

/** Pictures from the projects, in faint grain behind the text. */
export function Artwork() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) {
      return;
    }

    const field = new GrainField(canvas, window.innerWidth < 640 ? 1.5 : 2);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const scenes = new Map<ArtworkEntry, Promise<Scene>>();
    let wanted: ArtworkEntry | null = null;
    let shown: ArtworkEntry | null = null;
    let shownAt = 0;
    let level = 0;
    let frameId = 0;
    let lastFrame = 0;
    let frameGap = FRAME_MS;

    const opacityOf = (entry: ArtworkEntry) =>
      entry.solid ? SOLID_OPACITY : LINE_OPACITY;

    const drawStill = () => {
      container.style.opacity =
        wanted && wanted === shown
          ? `${opacityOf(wanted) * RESTING_SHARE}`
          : "0";
      if (shown) {
        field.draw(null);
      }
    };

    const pick = async () => {
      const entry = findArtwork();
      if (entry === wanted) {
        return;
      }
      wanted = entry;

      if (entry && entry !== shown) {
        let scene = scenes.get(entry);
        if (!scene) {
          scene = entry.load();
          scenes.set(entry, scene);
        }
        try {
          const loaded = await scene;
          if (wanted !== entry) {
            return;
          }
          field.show(loaded);
          shown = entry;
          shownAt = performance.now();
        } catch {
          // The page works without its picture.
          scenes.delete(entry);
          return;
        }
      }
      if (reducedMotion.matches) {
        drawStill();
      }
    };

    const animate = (now: number) => {
      frameId = window.requestAnimationFrame(animate);
      if (reducedMotion.matches || now - lastFrame < frameGap) {
        return;
      }
      const elapsed = Math.min(0.1, (now - lastFrame) / 1000);
      lastFrame = now;

      const surfacing = now - shownAt < SURFACE_SECONDS * 1000;
      const target =
        wanted && wanted === shown
          ? opacityOf(wanted) * (surfacing ? 1 : RESTING_SHARE)
          : 0;
      const speed = target > level ? 4 : 1.2;
      level += (target - level) * (1 - Math.exp(-elapsed * speed));
      container.style.opacity = level.toFixed(3);
      if (level < 0.004) {
        return;
      }

      // Slower devices get fewer frames instead of a page that stutters.
      const startedAt = performance.now();
      field.draw(elapsed);
      const cost = performance.now() - startedAt;
      frameGap = Math.min(
        SLOWEST_FRAME_MS,
        Math.max(FRAME_MS, frameGap * 0.9 + cost * 0.3),
      );
    };

    const resizeObserver = new ResizeObserver(() => {
      field.resize(container.clientWidth, container.clientHeight);
      if (reducedMotion.matches) {
        drawStill();
      }
    });
    resizeObserver.observe(container);
    reducedMotion.addEventListener("change", drawStill);
    const stopReading = onReadingLineChange(pick);
    frameId = window.requestAnimationFrame(animate);

    return () => {
      wanted = null;
      stopReading();
      resizeObserver.disconnect();
      reducedMotion.removeEventListener("change", drawStill);
      window.cancelAnimationFrame(frameId);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed left-1/2 top-0 z-0 h-lvh w-full max-w-[1100px] -translate-x-1/2 overflow-hidden opacity-0"
    >
      <canvas ref={canvasRef} className="block [image-rendering:pixelated]" />
    </div>
  );
}
