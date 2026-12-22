import { ArrowDown, ArrowUpRight, Github, Pause, Play } from "lucide-react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { type CSSProperties, lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { MagneticButton } from "@/components/motion/MagneticButton";
import { cn, formatShortModelBadge } from "@/lib/utils";
import { resolveGalleryAssetUrl } from "@/services/api";
import type { GalleryItem } from "@/types";

const FluidShaderCanvas = lazy(() =>
  import("@/components/motion/FluidShaderCanvas").then((m) => ({
    default: m.FluidShaderCanvas,
  })),
);

/** Plates shown in the marquee; pool is shuffled once per mount (stable across renders). */
const PLATE_COUNT = 12;
/** Marquee speed in px/s — duration is derived from the measured track width. */
const MARQUEE_SPEED = 40;

interface ShowcaseHeroProps {
  items: GalleryItem[];
  onExplore: () => void;
  onOpenItem: (id: string) => void;
}

function shuffle<T>(input: T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

interface HeroPlateProps {
  item: GalleryItem;
  onOpenItem: (id: string) => void;
  /** Duplicate track copy: hidden from AT and keyboard. */
  duplicate?: boolean;
}

function HeroPlate({ item, onOpenItem, duplicate = false }: HeroPlateProps) {
  const hasThumb = Boolean(item.thumbPath);
  // 0 = thumbnail, 1 = original file, 2 = neutral placeholder (never a broken img)
  const [stage, setStage] = useState(hasThumb ? 0 : 1);
  const src =
    stage === 0
      ? resolveGalleryAssetUrl(item.thumbPath!)
      : stage === 1
        ? resolveGalleryAssetUrl(item.filePath)
        : null;

  return (
    <button
      type="button"
      onClick={() => onOpenItem(item.id)}
      aria-hidden={duplicate || undefined}
      tabIndex={duplicate ? -1 : undefined}
      data-item-id={item.id}
      data-testid={duplicate ? undefined : "hero-plate"}
      className={cn(
        "group relative mr-4 flex h-[180px] w-[150px] shrink-0 flex-col justify-between overflow-hidden rounded-2xl border border-white/20 p-3 text-left",
        "transition-transform duration-300 hover:-translate-y-1",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85",
        "sm:mr-5 sm:h-[260px] sm:w-[220px] lg:h-[300px] lg:w-[250px]",
      )}
    >
      {src ? (
        <img
          src={src}
          alt={duplicate ? "" : item.prompt || "作品"}
          loading="eager"
          decoding="async"
          onError={() => setStage((s) => Math.min(s + 1, 2))}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-[#1c1c20] to-[#0c0c0e]" />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#080808]/88" />

      <span className="frost-pill relative z-10 inline-flex w-fit items-center rounded-full px-2.5 py-1 font-mono text-[10px] text-[#F4F4F5]">
        {item.width && item.height ? `${item.width} × ${item.height}` : "ORIGINAL"}
      </span>

      <span className="relative z-10 flex w-full items-center justify-between">
        <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-[#F4F4F5]">
          {formatShortModelBadge(item.model)}
        </span>
        <ArrowUpRight className="h-4 w-4 text-white/70" />
      </span>
    </button>
  );
}

export function ShowcaseHero({ items, onExplore, onOpenItem }: ShowcaseHeroProps) {
  const reduced = useReducedMotion();
  const containerRef = useRef<HTMLElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [paused, setPaused] = useState(false);
  const [offscreen, setOffscreen] = useState(false);
  const [durationSec, setDurationSec] = useState(60);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  });
  const yTitle = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : 48]);
  const opacityHero = useTransform(scrollYProgress, [0, 0.9], [1, 0.25]);
  const stripY = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : -28]);

  // Random pick from the usable pool: images only (videos would show broken
  // posters), never trashed. Memoized so re-renders never reshuffle mid-session.
  const plates = useMemo(() => {
    const pool = items.filter(
      (i) => !i.trashed && i.mediaType === "image" && (i.thumbPath || i.filePath),
    );
    return shuffle(pool).slice(0, PLATE_COUNT);
  }, [items]);

  const imageCount = useMemo(
    () => items.filter((i) => !i.trashed && i.mediaType === "image").length,
    [items],
  );
  const videoCount = useMemo(
    () => items.filter((i) => !i.trashed && i.mediaType === "video").length,
    [items],
  );

  // Measure one track half and derive a constant-speed duration.
  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const half = track.scrollWidth / 2;
      if (half > 0) setDurationSec(Math.max(20, Math.round(half / MARQUEE_SPEED)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(track);
    return () => ro.disconnect();
  }, [plates]);

  // Pause the marquee while it is scrolled out of view (saves compositing work).
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => setOffscreen(!(entries[0]?.isIntersecting ?? true)),
      { threshold: 0 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section
      ref={containerRef}
      className="dark relative isolate flex w-full flex-col justify-between overflow-hidden border-b border-border pt-24"
    >
      {/* Dark shader stage: section is scoped .dark so hero copy stays
          high-contrast in BOTH light and dark app themes. */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <Suspense fallback={<div className="h-full w-full bg-[#080808]" />}>
          <FluidShaderCanvas intensity={0.95} />
        </Suspense>
        <div
          className="absolute inset-x-0 top-0 h-px"
          style={{
            background:
              "linear-gradient(90deg, transparent 15%, rgba(218,218,219,0.5) 50%, transparent 85%)",
          }}
        />
      </div>

      <motion.div
        style={{ y: yTitle, opacity: opacityHero }}
        className="mx-auto flex w-full max-w-5xl flex-col items-center px-6 pt-4 text-center"
      >
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="frost-pill mb-5 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs tracking-[0.04em] text-foreground"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#DADADB] shadow-[0_0_8px_rgba(218,218,219,0.8)]" />
          <span>
            LUMEN · {imageCount} 件无损原图
            {videoCount > 0 ? ` 与 ${videoCount} 段影像` : ""}
          </span>
        </motion.div>

        <motion.h1
          initial={reduced ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="font-display text-4xl font-semibold tracking-tight text-foreground sm:text-6xl md:text-[64px] md:leading-[1.12]"
        >
          光影所至，帧帧原画。
        </motion.h1>

        <motion.p
          initial={reduced ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground"
        >
          多模型本地创作直出，保留无损原始画质、完整提示词与生成参数，点击即可沉浸检视。
        </motion.p>

        <motion.div
          initial={reduced ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="mt-7 flex flex-wrap items-center justify-center gap-3"
        >
          <MagneticButton
            onClick={onExplore}
            className="h-[42px] rounded-full bg-[#DADADB] px-6 text-sm font-semibold text-[#080808] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] transition-all hover:bg-[#F2F2F3]"
          >
            <ArrowDown className="h-4 w-4" />
            <span>浏览作品集</span>
          </MagneticButton>

          <a
            href="https://github.com/itsaxon/lumen-studio"
            target="_blank"
            rel="noreferrer"
            className="frost-pill inline-flex h-[42px] items-center gap-2 rounded-full px-5.5 text-sm font-medium text-foreground"
          >
            <Github className="h-4 w-4" />
            <span>本地拉取运行</span>
          </a>
        </motion.div>
      </motion.div>

      {/* Rightward auto-scrolling filmstrip: duplicated track for a seamless
          loop; the duplicate copy is aria-hidden and removed from tab order. */}
      {plates.length > 0 && (
        <motion.div
          style={{ y: stripY }}
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.7, delay: 0.2 }}
          className="mt-12 w-full pb-10"
        >
          <div className="mx-auto mb-4 flex w-full max-w-[1440px] items-center justify-between px-6">
            <span className="font-mono text-[11px] tracking-[0.12em] text-muted-foreground">
              精选作品 · 每次随机
            </span>
            {!reduced && (
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-pressed={paused}
                className="frost-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85"
              >
                {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                <span>{paused ? "继续滚动" : "暂停滚动"}</span>
              </button>
            )}
          </div>

          <section
            ref={viewportRef}
            aria-roledescription="carousel"
            aria-label="精选作品横向滚动展示"
            data-testid="hero-marquee"
            data-paused={paused}
            data-offscreen={offscreen}
            className="lumen-marquee relative w-full overflow-hidden"
          >
            <div
              ref={trackRef}
              data-testid="hero-marquee-track"
              className="lumen-marquee-track flex w-max"
              style={{ "--marquee-duration": `${durationSec}s` } as CSSProperties}
            >
              {plates.map((item) => (
                <HeroPlate key={item.id} item={item} onOpenItem={onOpenItem} />
              ))}
              {plates.map((item) => (
                <HeroPlate key={`dup-${item.id}`} item={item} onOpenItem={onOpenItem} duplicate />
              ))}
            </div>
          </section>
        </motion.div>
      )}
    </section>
  );
}
