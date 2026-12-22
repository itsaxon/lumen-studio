import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface FluidShaderCanvasProps {
  className?: string;
  intensity?: number;
}

const VERT_SRC = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

/* Pure Obsidian #080808 void + translucent pearl-white #DADADB mist + subtle localized #47C86D core */
const FRAG_SRC = `
precision mediump float;
uniform vec2 u_res;
uniform float u_time;
uniform float u_intensity;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = rot * p * 2.02;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res.xy;
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res.xy) / min(u_res.x, u_res.y);

  float t = u_time * 0.16;
  float n = fbm(p * 1.35 + vec2(t * 0.4, -t * 0.3));
  float n2 = fbm(p * 2.1 - vec2(t * 0.35, t * 0.25) + n);

  vec3 cBase = vec3(0.031, 0.031, 0.031);
  vec3 cFrost = vec3(0.855, 0.855, 0.859);
  vec3 cGreen = vec3(0.278, 0.784, 0.427);

  float topMist = smoothstep(0.95, 0.05, length((uv - vec2(0.5, 0.92)) * vec2(1.15, 1.75)));
  float centerCore = smoothstep(0.45, 0.0, length((uv - vec2(0.5, 0.36)) * vec2(1.6, 1.8)));

  vec3 col = cBase;
  col = mix(col, cFrost, topMist * (0.11 + 0.09 * n2) * u_intensity);
  col = mix(col, cGreen, centerCore * (0.14 + 0.08 * n) * u_intensity);

  float grain = (hash(uv * u_res + fract(u_time)) - 0.5) * 0.018;
  col += grain;

  gl_FragColor = vec4(col, 1.0);
}
`;

export function FluidShaderCanvas({ className, intensity = 1 }: FluidShaderCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionQuery?.matches ?? false;
    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      powerPreference: "low-power",
    });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const posLoc = gl.getAttribLocation(prog, "a_pos");
    const resLoc = gl.getUniformLocation(prog, "u_res");
    const timeLoc = gl.getUniformLocation(prog, "u_time");
    const intensityLoc = gl.getUniformLocation(prog, "u_intensity");

    const coarseQuery = window.matchMedia?.("(hover: none), (pointer: coarse)");
    const coarse = coarseQuery?.matches ?? false;
    const maxScale = coarse ? 0.5 : 0.75;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1);
      let scale = dpr * maxScale;
      const cw = Math.max(1, canvas.clientWidth);
      const ch = Math.max(1, canvas.clientHeight);
      // Keep the shader cheap: cap internal resolution at ~960x540.
      scale = Math.min(scale, 960 / cw, 540 / ch);
      const w = Math.max(1, Math.floor(cw * scale));
      const h = Math.max(1, Math.floor(ch * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const start = performance.now();
    let rafId = 0;
    let lastDraw = 0;
    let visible = true;
    let onScreen = true;
    const frameInterval = coarse ? 50 : 33; // ~20fps on touch devices, ~30fps on desktop

    const renderFrame = (now: number) => {
      // Resize is handled by ResizeObserver; reading clientWidth/Height here
      // every frame would force layout on the main thread.
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(prog);
      gl.enableVertexAttribArray(posLoc);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      gl.uniform2f(resLoc, canvas.width, canvas.height);
      gl.uniform1f(timeLoc, (now - start) / 1000);
      gl.uniform1f(intensityLoc, intensity);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    const shouldRun = () => visible && onScreen && !reducedMotion;

    const loop = (now: number) => {
      rafId = 0;
      if (!shouldRun()) return;
      if (now - lastDraw >= frameInterval) {
        lastDraw = now;
        renderFrame(now);
      }
      rafId = requestAnimationFrame(loop);
    };

    const kick = () => {
      if (shouldRun() && !rafId) rafId = requestAnimationFrame(loop);
    };

    renderFrame(performance.now());
    kick();

    const onVisibility = () => {
      visible = document.visibilityState !== "hidden";
      kick();
    };
    document.addEventListener("visibilitychange", onVisibility);

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => {
          onScreen = entries[0]?.isIntersecting ?? true;
          kick();
        },
        { threshold: 0 },
      );
      io.observe(canvas);
    }

    const onMotionChange = () => {
      reducedMotion = motionQuery?.matches ?? false;
      if (reducedMotion) renderFrame(performance.now());
      kick();
    };
    motionQuery?.addEventListener("change", onMotionChange);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      motionQuery?.removeEventListener("change", onMotionChange);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [intensity]);

  return <canvas ref={canvasRef} className={cn("block h-full w-full bg-[#080808]", className)} />;
}
