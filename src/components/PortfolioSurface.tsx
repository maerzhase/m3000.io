"use client";

import {
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  BAYER_GLSL,
  createProgram,
  QUAD_POSITIONS,
  VERTEX_SHADER_SOURCE,
} from "./shaders/quad";

const Smoke = lazy(() => import("./BackgroundShader"));

const TRACK_POINTS = 12;
const FADE_MS = 560;

const paper = `
precision highp float;
uniform vec2 size;
uniform vec4 track[${TRACK_POINTS}]; // position, remaining life, distance from tip
uniform int count;
uniform float strokeLength;
uniform vec4 bounds;
${BAYER_GLSL}

float grain(vec2 p) {
  vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  vec2 pixel = floor(gl_FragCoord.xy);
  float weight = 0.0;
  vec2 shift = vec2(0.0);
  if (pixel.x >= bounds.x && pixel.y >= bounds.y && pixel.x <= bounds.z && pixel.y <= bounds.w) {
    // Brush the grid along the actual stroke. Taper both ends so a slow
    // movement leaves a short fold and a stopped pointer has no footprint.
    for (int i = 1; i < ${TRACK_POINTS}; ++i) {
      if (i >= count) break;
      vec4 a = track[i-1];
      vec4 b = track[i];
      vec2 segment = b.xy - a.xy;
      float len = max(0.01, length(segment));
      vec2 dir = segment / len;
      vec2 delta = pixel - a.xy;
      float along = dot(delta, dir);
      float t = clamp(along / len, 0.0, 1.0);
      float tip = mix(a.w, b.w, t);
      float life = mix(a.z, b.z, t);
      float taper = smoothstep(0.0, min(26.0, max(1.0, strokeLength * 0.42)), tip) * (1.0 - smoothstep(45.0, 255.0, tip));
      taper *= smoothstep(0.0, min(65.0, max(1.0, strokeLength * 0.4)), strokeLength - tip);
      float width = 3.0 + 34.0 * taper * life;
      float side = dot(delta, vec2(-dir.y, dir.x));
      float cutoff = abs(along - t * len);
      float brush = 1.0 - smoothstep(0.0, width, abs(side) + cutoff * 1.6);
      float force = brush * life * taper * smoothstep(0.0, 22.0, strokeLength);
      if (force > weight) {
        weight = force;
        shift = dir * (4.0 + 1.5 * sin(side * 0.48)) * force;
      }
    }
  }
  vec2 cell = pixel + 0.5 + shift;
  vec2 uv = (pixel + 0.5) / size;
  vec2 p = (uv - 0.5) * vec2(size.x / size.y, 1.0);
  // A pair of wide tonal curves printed on a fixed one-pixel screen.
  float a = length((p - vec2(0.75, 0.85)) * vec2(0.84, 1.0));
  float b = length(p + vec2(0.88, 0.96));
  float tone = max(1.0 - smoothstep(0.0, 0.53, abs(a - 0.75)),
                   1.0 - smoothstep(0.0, 0.5, abs(b - 0.68)));
  float margin = smoothstep(0.0, 1.0, abs(uv.x - 0.5) * 2.0);
  float ink = tone * (0.10 + margin * 0.28) + weight * 0.39;
  // Let the dots gather under the pointer without changing the resting print.
  float fine = smoothstep(0.0, 0.09, ink - bayer4(cell));
  float coarse = smoothstep(0.0, 0.09, ink - bayer4(cell * 0.5));
  float dotValue = mix(fine, coarse, 0.75 * smoothstep(0.2, 1.0, weight));
  float fiber = grain(pixel) - 0.5;
  float value = 0.048 + fiber * 0.024 + dotValue * (0.058 + weight * 0.105);
  gl_FragColor = vec4(vec3(value), 1.0);
}
`;

function Paper() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
    });
    if (!canvas || !gl) return;
    const program = createProgram(gl, VERTEX_SHADER_SOURCE, paper);
    if (!program) return;
    // biome-ignore lint/correctness/useHookAtTopLevel: WebGL API
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, QUAD_POSITIONS, gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const size = gl.getUniformLocation(program, "size");
    const track = gl.getUniformLocation(program, "track[0]");
    const strokeLength = gl.getUniformLocation(program, "strokeLength");
    const count = gl.getUniformLocation(program, "count");
    const bounds = gl.getUniformLocation(program, "bounds");
    const samples = new Float32Array(TRACK_POINTS * 4);
    const points: { x: number; y: number; time: number }[] = [];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    const draw = (now: number) => {
      if (reduced.matches || (points[0] && now - points[0].time >= FADE_MS))
        points.length = 0;
      let distance = 0;
      let left = canvas.width,
        bottom = canvas.height,
        right = 0,
        top = 0;
      for (let i = 0; i < points.length; i++) {
        const { x, y, time } = points[i];
        if (i) distance += Math.hypot(x - points[i - 1].x, y - points[i - 1].y);
        const age = Math.max(0, Math.min(1, (now - time) / FADE_MS));
        samples[i * 4] = x;
        samples[i * 4 + 1] = y;
        samples[i * 4 + 2] = 1 - age * age * (3 - 2 * age);
        samples[i * 4 + 3] = distance;
        left = Math.min(left, x);
        bottom = Math.min(bottom, y);
        right = Math.max(right, x);
        top = Math.max(top, y);
      }
      gl.uniform4f(bounds, left - 46, bottom - 46, right + 46, top + 46);
      gl.uniform4fv(track, samples);
      gl.uniform1f(strokeLength, distance);
      gl.uniform1i(count, points.length);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      frame = points.length > 1 ? requestAnimationFrame(draw) : 0;
    };
    const invalidate = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const resize = () => {
      // Deliberately use CSS pixels so the printed dots keep the same size.
      points.length = 0;
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(size, canvas.width, canvas.height);
      invalidate();
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch" || reduced.matches) return;
      const time = performance.now();
      const x = event.clientX;
      const y = canvas.height - event.clientY;
      if (points.length && time - points[0].time > 120) points.length = 0;
      // Coalesce high-rate pointer events without losing the latest endpoint.
      if (points.length > 1 && time - points[1].time < 24) points.shift();
      points.unshift({ x, y, time });
      if (points.length > TRACK_POINTS) points.pop();
      invalidate();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    };
  }, []);
  return (
    <canvas
      aria-hidden
      ref={ref}
      className="pointer-events-none fixed inset-0 size-full"
    />
  );
}

export function PortfolioSurface({ children }: { children: ReactNode }) {
  const [smoke, setSmoke] = useState(false);
  useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      setSmoke(new URLSearchParams(location.search).get("surface") === "smoke");
    }
  }, []);
  if (smoke)
    return (
      <Suspense fallback={children}>
        <Smoke>{children}</Smoke>
      </Suspense>
    );
  return (
    <div className="paper-surface relative min-h-dvh bg-[#0c0c0c] text-white">
      <Paper />
      <div className="relative">{children}</div>
    </div>
  );
}
