import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { DotMatrixWordmark } from "@/components/motion/DotMatrixWordmark";
import { cn } from "@/lib/utils";
import { resolveGalleryAssetUrl } from "@/services/api";
import type { GalleryItem } from "@/types";

/** Plates shown in the marquee; pool is shuffled once per mount (stable across renders). */
const PLATE_COUNT = 12;
/** Marquee speed in px/s — duration is derived from the measured track width. */
const MARQUEE_SPEED = 40;

interface ShowcaseHeroProps {
  items: GalleryItem[];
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
    </button>
  );
}

export function ShowcaseHero({ items, onOpenItem }: ShowcaseHeroProps) {
  const reduced = useReducedMotion();
  const containerRef = useRef<HTMLElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [offscreen, setOffscreen] = useState(false);
  const [durationSec, setDurationSec] = useState(60);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  });
  const yTitle = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : 48]);
  const opacityHero = useTransform(scrollYProgress, [0, 0.9], [1, 0.25]);

  // Random pick from the usable pool: images only (videos would show broken
  // posters). Memoized so re-renders never reshuffle mid-session.
  const plates = useMemo(() => {
    const pool = items.filter((i) => i.mediaType === "image" && (i.thumbPath || i.filePath));
    return shuffle(pool).slice(0, PLATE_COUNT);
  }, [items]);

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

  const heroDotFadeMask =
    "linear-gradient(to top, black 0%, rgba(0, 0, 0, 0.72) 26%, rgba(0, 0, 0, 0.24) 56%, rgba(0, 0, 0, 0.05) 82%, transparent 100%)";

  return (
    <section
      ref={containerRef}
      className="relative isolate flex w-full flex-col justify-between overflow-hidden pt-24"
    >
      {/* Seamless upward dot-grid continuation from #lumen-gallery: stays
          strictly within the scrolling marquee height and fades softly to 0 at
          the top edge of the marquee plates without reaching the LUMEN wordmark. */}
      {plates.length > 0 && (
        <div
          aria-hidden="true"
          data-testid="showcase-hero-dot-grid"
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[180px] text-foreground opacity-[0.18] sm:h-[260px] lg:h-[300px]"
          style={{
            backgroundImage: "radial-gradient(circle, currentColor 1.15px, transparent 1.45px)",
            backgroundSize: "18px 18px",
            backgroundPosition: "0 100%",
            maskImage: heroDotFadeMask,
            WebkitMaskImage: heroDotFadeMask,
          }}
        />
      )}
      <motion.div
        style={{ y: yTitle, opacity: opacityHero }}
        className="mx-auto w-full max-w-[1680px] px-3 pt-4 sm:px-6"
      >
        <h1 className="sr-only">Lumen 原画展厅</h1>
        <DotMatrixWordmark
          text="LUMEN"
          className="pointer-events-none w-full select-none text-foreground opacity-[0.3]"
        />
      </motion.div>

      {/* Rightward auto-scrolling filmstrip: duplicated track for a seamless
          loop; the duplicate copy is aria-hidden and removed from tab order.
          Flush to the section bottom (no pb-*, no upward scroll drift) so the
          model filter bar below sits symmetrically centered between the marquee
          and the masonry gallery. */}
      {plates.length > 0 && (
        <motion.div
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.7, delay: 0.2 }}
          className="mt-12 w-full"
        >
          <section
            ref={viewportRef}
            aria-roledescription="carousel"
            aria-label="精选作品横向滚动展示"
            data-testid="hero-marquee"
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
