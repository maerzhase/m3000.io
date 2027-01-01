// Turns a greyscale picture into 1-bit grain with an ordered dither.

const BAYER = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36,
  14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41,
  51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23,
  61, 29, 53, 21,
].map((value) => (value + 0.5) / 64);

const DISSOLVE_SECONDS = 0.9;
const EDGE = 0.07;

export interface Stage {
  /** Size of the visible area. The shorter side is always 100 units. */
  width: number;
  height: number;
}

/** Draws in greys around the origin. Anything left transparent stays empty. */
export type Scene = (
  context: CanvasRenderingContext2D,
  seconds: number,
  stage: Stage,
) => void;

function hash(x: number, y: number) {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export class GrainField {
  private readonly output: CanvasRenderingContext2D;
  private readonly sketch: CanvasRenderingContext2D;
  private image: ImageData | null = null;
  private bits = new Uint8Array(0);
  private previous = new Uint8Array(0);
  private scene: Scene | null = null;
  private seconds = 0;
  private dissolve = 1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly cellSize: number,
  ) {
    const output = canvas.getContext("2d");
    const sketch = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true });
    if (!output || !sketch) {
      throw new Error("Canvas 2D is not available");
    }
    this.output = output;
    this.sketch = sketch;
  }

  resize(width: number, height: number) {
    // Whole device pixels per cell keep the grain even.
    const ratio = window.devicePixelRatio || 1;
    const cell = Math.max(1, Math.round(this.cellSize * ratio)) / ratio;
    const columns = Math.max(1, Math.ceil(width / cell));
    const rows = Math.max(1, Math.ceil(height / cell));
    if (columns === this.canvas.width && rows === this.canvas.height) {
      return;
    }

    for (const target of [this.canvas, this.sketch.canvas]) {
      target.width = columns;
      target.height = rows;
    }
    this.canvas.style.width = `${columns * cell}px`;
    this.canvas.style.height = `${rows * cell}px`;
    this.image = this.output.createImageData(columns, rows);
    this.bits = new Uint8Array(columns * rows);
    this.previous = new Uint8Array(columns * rows);
  }

  show(scene: Scene) {
    this.previous.set(this.bits);
    this.scene = scene;
    this.seconds = 0;
    this.dissolve = 0;
  }

  /** Draws one frame. Without elapsed time it goes straight to a still. */
  draw(elapsedSeconds: number | null) {
    const { image, scene, sketch } = this;
    if (!image || !scene) {
      return;
    }

    if (elapsedSeconds === null) {
      this.seconds = 3;
      this.dissolve = 1;
    } else {
      this.seconds += elapsedSeconds;
      this.dissolve = Math.min(
        1,
        this.dissolve + elapsedSeconds / DISSOLVE_SECONDS,
      );
    }

    const { width, height } = image;
    const unit = Math.min(width, height) / 100;
    sketch.setTransform(1, 0, 0, 1, 0, 0);
    sketch.clearRect(0, 0, width, height);
    sketch.save();
    sketch.setTransform(unit, 0, 0, unit, width / 2, height / 2);
    scene(sketch, this.seconds, {
      width: width / unit,
      height: height / unit,
    });
    sketch.restore();

    const greys = sketch.getImageData(0, 0, width, height).data;
    const threshold = this.dissolve * 1.25 - 0.12;

    for (let y = 0, index = 0; y < height; y += 1) {
      const fromEdge = Math.min(y, height - 1 - y) / height;
      const fade = Math.min(1, fromEdge / EDGE);
      for (let x = 0; x < width; x += 1, index += 1) {
        const offset = index * 4;
        const light = (greys[offset] * greys[offset + 3] * fade) / 65025;
        const arrived =
          this.dissolve === 1 ||
          hash(x >> 2, y >> 2) * 0.55 + (y / height) * 0.45 <= threshold;
        const bit = arrived
          ? Number(light > BAYER[(y & 7) * 8 + (x & 7)])
          : this.previous[index];
        this.bits[index] = bit;
        image.data[offset] = 255;
        image.data[offset + 1] = 255;
        image.data[offset + 2] = 255;
        image.data[offset + 3] = bit * 255;
      }
    }

    this.output.putImageData(image, 0, 0);
  }
}
