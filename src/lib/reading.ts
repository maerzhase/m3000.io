/**
 * The height in the viewport where the visitor is reading. On phones that is
 * the middle. On larger screens it travels down with the scroll position, so
 * the first and the last chapter are both reached on a short page.
 */
export function getReadingLine() {
  const height = window.innerHeight;
  if (window.innerWidth < 640) {
    return height * 0.5;
  }

  const scrollable = document.documentElement.scrollHeight - height;
  const progress =
    scrollable > 0 ? Math.min(Math.max(window.scrollY / scrollable, 0), 1) : 0;
  return height * (0.3 + 0.55 * progress);
}

/** Calls back at most once per frame while the page scrolls or resizes. */
export function onReadingLineChange(callback: () => void) {
  let frameId = 0;
  const schedule = () => {
    frameId ||= window.requestAnimationFrame(() => {
      frameId = 0;
      callback();
    });
  };

  schedule();
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);

  return () => {
    window.cancelAnimationFrame(frameId);
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
  };
}
