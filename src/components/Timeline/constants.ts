export const NODE_OFFSET_Y = 14;
export const NODE_END_INSET = 16;
export const LINE_COLOR = "rgba(160, 160, 168, 0.68)";
export const DURATION_COLOR = "rgba(228, 228, 232, 0.34)";
export const DURATION_BRANCH_LEAD = 22;

export interface GraphLayout {
  laneGap: number;
  inset: number;
  durationOffset: number;
}

export const REGULAR_LAYOUT: GraphLayout = {
  laneGap: 20,
  inset: 8,
  durationOffset: 7,
};

// Phones: the lanes move closer together and into the page margin, which
// leaves the width to the text.
export const COMPACT_LAYOUT: GraphLayout = {
  laneGap: 11,
  inset: 5,
  durationOffset: 5,
};

export const COMPACT_QUERY = "(max-width: 639px)";

export const MAX_SHADER_PATH_POINTS = 24;
export const TIMEFRAME_HIGHLIGHT_WIDTH = 5;
