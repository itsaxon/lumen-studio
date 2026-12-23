import type { SVGProps } from "react";

type GlyphProps = SVGProps<SVGSVGElement>;

/**
 * Isometric cube for the model picker — "which model / engine is this".
 * Same 24px grid, 1.8 stroke and round joins as the lucide set used around it.
 */
export function ModelGlyph(props: GlyphProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M12 3.2 20 7.7v8.6L12 20.8 4 16.3V7.7Z" />
      <path d="M4 7.7 12 12.2l8-4.5" />
      <path d="M12 12.2v8.6" />
    </svg>
  );
}

/**
 * Viewfinder + spark for "立即生成" — a frame being brought to life, rather
 * than the generic Sparkles glyph it shared with the model picker before.
 */
export function GenerateGlyph(props: GlyphProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M4 8.2V5.6A1.6 1.6 0 0 1 5.6 4h2.6" />
      <path d="M20 8.2V5.6A1.6 1.6 0 0 0 18.4 4h-2.6" />
      <path d="M4 15.8v2.6A1.6 1.6 0 0 0 5.6 20h2.6" />
      <path d="M20 15.8v2.6A1.6 1.6 0 0 1 18.4 20h-2.6" />
      <path d="M12 7.4c.4 2.5 2.1 4.2 4.6 4.6-2.5.4-4.2 2.1-4.6 4.6-.4-2.5-2.1-4.2-4.6-4.6 2.5-.4 4.2-2.1 4.6-4.6Z" />
    </svg>
  );
}
