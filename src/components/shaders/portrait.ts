// Both passes use portrait-local coordinates, with the rim at radius 40.
export const PORTRAIT_FIELD = `
uniform vec4 u_portrait; // center in UV, viewport height in local units, reveal
uniform vec2 u_entry;

vec2 portraitPoint(vec2 uv) {
  return (uv - u_portrait.xy) * vec2(u_resolution.x / u_resolution.y, 1.0) * u_portrait.z;
}

float releaseAt(vec2 normal) {
  float facing = dot(normal, u_entry / max(length(u_entry), 1.0));
  // Break the emission front into lobes shared by the visible fragments
  // and the lower resolution wake, so the smoke follows the shedding edge.
  float lobes = 0.86 + 0.14 * sin(normal.x * 17.0 + normal.y * 11.0);
  return u_portrait.w * (0.59 + 0.41 * facing) * lobes;
}
`;

export const PORTRAIT_COMPOSITE = `
uniform sampler2D u_photo;
uniform float u_photo_aspect;
uniform float u_scatter;

vec3 portrait(vec3 background, vec2 p, vec4 pressure, float fog, vec2 momentum) {
  float r = length(p);
  vec2 normal = p / max(r, 0.01);
  // Photo coordinates never move. Only loose flecks outside the crop
  // follow the smoke, so even a fast swipe cannot stretch the silhouette.
  vec2 uv = 0.5 + p * vec2(1.0, -u_photo_aspect) / 80.0;
  vec3 color = texture2D(u_photo, uv).rgb;
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  float threshold = bayer4(p + 40.0);
  float ink = floor(luma * 4.0 + threshold) / 4.0;
  vec3 silver = vec3(mix(luma, ink, 0.86));
  float wave = u_portrait.w * (57.0 + length(u_entry)) - distance(p, u_entry);
  float reveal = smoothstep(-8.0, 12.0, wave + (threshold - 0.5) * 7.0)
    * smoothstep(0.0, 0.22, u_portrait.w);
  vec3 result = mix(silver, mix(vec3(luma), color, 0.35), reveal);
  float alpha = 1.0 - smoothstep(39.5, 40.5, r);

  float release = releaseAt(normal) * u_scatter;
  if (r > 40.5 && release > 0.0) {
    vec2 drift = pressure.xy * u_portrait.z + momentum * 8.0;
    drift *= min(1.0, 4.0 / max(length(drift), 0.01));
    float fleck = bayer4(p - drift * release);
    float falloff = 1.0 - smoothstep(41.0, 54.0, r);
    float glint = smoothstep(0.75, 0.95, fleck + fog * 0.09);
    background += vec3(0.32) * glint * release * falloff * (0.6 + fog);
  }
  return mix(background, result, alpha);
}
`;

// Deposit a short, directional impulse into the same persistent wake as the
// pointer. No continuous emission while the pointer is stationary.
export const PORTRAIT_WAKE = `
uniform float u_release;
void emitPortrait(vec2 uv, inout float trail, inout vec2 velocity) {
  if (u_release <= 0.0) return;
  vec2 p = portraitPoint(uv);
  float r = length(p);
  if (r < 28.0 || r > 85.0) return;
  vec2 n = p / r;
  float strength = releaseAt(n);
  float offset = r - 40.0 - 9.0 * strength;
  float impulse = strength * u_release * exp(-offset * offset / 64.0);
  trail = min(1.0, trail + impulse);
  velocity = mix(velocity, n * 0.65, min(1.0, impulse));
}
`;

export function attachPortrait(
  gl: WebGLRenderingContext,
  program: WebGLProgram,
  trail: WebGLProgram,
  image: HTMLImageElement | null,
) {
  const target = image?.parentElement;
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  // Keep the sampler complete while the image loads.
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    null,
  );
  const photo = gl.getUniformLocation(program, "u_photo");
  const aspect = gl.getUniformLocation(program, "u_photo_aspect");
  const scatter = gl.getUniformLocation(program, "u_scatter");
  const release = gl.getUniformLocation(trail, "u_release");
  const uniforms = (pass: WebGLProgram) => ({
    bounds: gl.getUniformLocation(pass, "u_portrait"),
    entry: gl.getUniformLocation(pass, "u_entry"),
  });
  const scene = uniforms(program);
  const wake = uniforms(trail);
  let ready = false;
  let active = false;
  let progress = 0;
  let x = 0,
    y = 0;
  const bounds = new Float32Array(4);
  const load = () => {
    if (!image?.naturalWidth || !texture || gl.isContextLost()) return;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    ready = true;
  };
  const enter = (event: PointerEvent) => {
    if (!target) return;
    const rect = target.getBoundingClientRect();
    x = ((event.clientX - rect.left) / rect.width - 0.5) * 80;
    y = (0.5 - (event.clientY - rect.top) / rect.height) * 80;
    active = true;
  };
  const leave = () => {
    active = false;
  };
  const fallback = () => {
    ready = false;
    if (image) image.style.opacity = "";
  };
  image?.addEventListener("load", load);
  if (image?.complete) load();
  target?.addEventListener("pointerenter", enter);
  target?.addEventListener("pointerleave", leave);
  target?.addEventListener("pointercancel", leave);
  gl.canvas.addEventListener("webglcontextlost", fallback);
  return {
    measure(width: number, height: number) {
      if (!target) return;
      const rect = target.getBoundingClientRect();
      bounds[0] = (rect.left + rect.width / 2) / width;
      bounds[1] = 1 - (rect.top + rect.height / 2) / height;
      bounds[2] = rect.width ? (height * 80) / rect.width : 0;
    },
    resetWake() {
      gl.uniform1f(release, 0);
    },
    updateWake(dt: number, reduce: boolean) {
      const previous = progress;
      progress = reduce
        ? Number(active)
        : Math.max(0, Math.min(1, progress + dt / (active ? 0.46 : -0.68)));
      bounds[3] = progress;
      gl.uniform4fv(wake.bounds, bounds);
      gl.uniform2f(wake.entry, x, y);
      gl.uniform1f(
        release,
        ready && !reduce ? Math.max(0, progress - previous) * 0.95 : 0,
      );
    },
    bind(reduce: boolean) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(photo, 2);
      gl.uniform1f(
        aspect,
        ready && image ? image.naturalWidth / image.naturalHeight : 0,
      );
      gl.uniform1f(scatter, reduce ? 0 : 1);
      gl.uniform4fv(scene.bounds, bounds);
      gl.uniform2f(scene.entry, x, y);
      if (ready && image && image.style.opacity !== "0")
        image.style.opacity = "0";
    },
    dispose() {
      fallback();
      image?.removeEventListener("load", load);
      target?.removeEventListener("pointerenter", enter);
      target?.removeEventListener("pointerleave", leave);
      target?.removeEventListener("pointercancel", leave);
      gl.canvas.removeEventListener("webglcontextlost", fallback);
      gl.deleteTexture(texture);
    },
  };
}
