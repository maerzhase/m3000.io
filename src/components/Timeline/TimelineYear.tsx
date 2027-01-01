"use client";

import { useEffect, useId, useRef } from "react";
import { getReadingLine, onReadingLineChange } from "@/lib/reading";
import type { DurationGeometry, RouteInterval } from "./types";

const GLOW_RADIUS = 190;

/** The dot of a station marks its start year, so each interval counts down. */
function yearAt(intervals: RouteInterval[], y: number) {
  for (const { points, yearStart, yearEnd } of intervals) {
    const top = points[0]?.y ?? 0;
    const bottom = points[points.length - 1]?.y ?? 0;
    if (y < top || y > bottom) {
      continue;
    }

    const progress = (y - top) / Math.max(bottom - top, 1);
    const year = yearStart - progress * (yearStart - yearEnd);
    return Math.max(yearEnd, Math.ceil(year) - 1);
  }

  return null;
}

/**
 * Names the year at the reading line and lights up every duration that was
 * running in it, so overlapping stations are visible at a glance.
 */
export function TimelineYear({
  width,
  height,
  routeIntervals,
  durations,
}: {
  width: number;
  height: number;
  routeIntervals: RouteInterval[];
  durations: DurationGeometry[];
}) {
  const gradientId = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const gradientRef = useRef<SVGLinearGradientElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);

  useEffect(
    () =>
      onReadingLineChange(() => {
        const svg = svgRef.current;
        const label = labelRef.current;
        if (!svg || !label) {
          return;
        }

        const rect = svg.getBoundingClientRect();
        const readingLine = getReadingLine();
        const y = readingLine - rect.top;
        const year = yearAt(routeIntervals, y);

        gradientRef.current?.setAttribute("y1", `${y - GLOW_RADIUS}`);
        gradientRef.current?.setAttribute("y2", `${y + GLOW_RADIUS}`);

        // Fixed to the viewport rather than moved along with the page, so it
        // stays steady while scrolling on touch devices.
        label.style.left = `${rect.left + rect.width / 2}px`;
        label.style.top = `${readingLine}px`;
        label.style.opacity = year === null ? "0" : "1";
        if (year !== null) {
          label.textContent = `${year}`;
        }
      }),
    [routeIntervals],
  );

  return (
    <>
      <svg
        ref={svgRef}
        className="pointer-events-none absolute right-0 top-0 z-10 overflow-visible"
        width={width}
        height={height}
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            ref={gradientRef}
            id={gradientId}
            gradientUnits="userSpaceOnUse"
            x1="0"
            x2="0"
            y1={-2 * GLOW_RADIUS}
            y2="0"
          >
            <stop offset="0" stopColor="white" stopOpacity="0" />
            <stop offset="0.5" stopColor="white" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </linearGradient>
        </defs>
        {durations.map(({ path }) =>
          path ? (
            <path
              key={path}
              d={path}
              stroke={`url(#${gradientId})`}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ) : null,
        )}
      </svg>
      <div
        ref={labelRef}
        aria-hidden="true"
        className="pointer-events-none fixed z-30 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/30 bg-[#070707] px-1.5 py-[3px] font-mono text-[10px] leading-none text-white opacity-0 transition-opacity duration-200"
      />
    </>
  );
}
