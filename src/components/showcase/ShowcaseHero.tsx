import { ArrowDown, ArrowUpRight, Github } from "lucide-react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { FluidShaderCanvas } from "@/components/motion/FluidShaderCanvas";
import { MagneticButton } from "@/components/motion/MagneticButton";
import { cn, formatShortModelBadge } from "@/lib/utils";
import { resolveGalleryAssetUrl } from "@/services/api";
import type { GalleryItem } from "@/types";

interface ShowcaseHeroProps {
  items: GalleryItem[];
  onExplore: () => void;
  onOpenItem: (id: string) => void;
}

export function ShowcaseHero({ items, onExplore, onOpenItem }: ShowcaseHeroProps) {
  const reduced = useReducedMotion();
  const containerRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  });

  const yTitle = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : 48]);
  const opacityHero = useTransform(scrollYProgress, [0, 0.9], [1, 0.25]);
  const stripY = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : -28]);

  // Build up to 5 spotlight plates for the horizontal horizon filmstrip (center = featured!)
  const filmstrip = items.slice(0, 5);
  const centerIdx = Math.floor(filmstrip.length / 2);

  return (
    <section
      ref={containerRef}
      className="relative flex w-full flex-col justify-between overflow-hidden border-b border-border pt-24"
    >
      {/* Pure Obsidian #080808 + Translucent Pearl-White #DADADB Mist + Localized #47C86D Core */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <FluidShaderCanvas intensity={0.95} />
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
        {/* Frosted Pearl-White Eyebrow Pill + Single 6px #47C86D Dot */}
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="frost-pill mb-5 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs tracking-[0.04em] text-foreground"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#47C86D] shadow-[0_0_8px_#47C86D]" />
          <span>LUMEN · {items.length} 件无损原图与 4K 影像</span>
        </motion.div>

        {/* Monumental Chinese Serif Display Statement */}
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

        {/* Dual Pill CTAs */}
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
            href="https://github.com"
            target="_blank"
            rel="noreferrer"
            className="frost-pill inline-flex h-[42px] items-center gap-2 rounded-full px-5.5 text-sm font-medium text-foreground"
          >
            <Github className="h-4 w-4" />
            <span>本地拉取运行</span>
          </a>
        </motion.div>
      </motion.div>

      {/* Horizon 5-Plate Spotlight Filmstrip (Exact Match to 05 V2!) */}
      {filmstrip.length > 0 && (
        <motion.div
          style={{ y: stripY }}
          className="mx-auto mt-12 flex w-full max-w-[1440px] items-end justify-center gap-4 px-6 sm:gap-5"
        >
          {filmstrip.map((item, idx) => {
            const dist = Math.abs(idx - centerIdx);
            const isCenter = idx === centerIdx;
            const src = resolveGalleryAssetUrl(
              isCenter ? item.filePath : item.thumbPath || item.filePath,
            );
            const heightClass = isCenter
              ? "h-[220px] w-[210px] sm:h-[316px] sm:w-[296px]"
              : dist === 1
                ? "hidden sm:flex h-[250px] sm:h-[278px] w-[220px] sm:w-[252px] opacity-85"
                : "hidden lg:flex h-[240px] w-[228px] opacity-60";

            return (
              <motion.button
                key={item.id}
                type="button"
                onClick={() => onOpenItem(item.id)}
                initial={reduced ? false : { opacity: 0, y: 28 }}
                animate={{ opacity: isCenter ? 1 : dist === 1 ? 0.86 : 0.62, y: 0 }}
                transition={{ duration: 0.7, delay: 0.22 + idx * 0.06 }}
                whileHover={reduced ? undefined : { y: -8, opacity: 1 }}
                className={cn(
                  "group relative flex shrink-0 flex-col justify-between overflow-hidden rounded-t-[20px] border border-b-0 p-3.5 text-left transition-all cursor-pointer",
                  heightClass,
                  isCenter ? "border-[#47C86D]/65" : "border-[#DADADB]/28",
                )}
              >
                <img
                  src={src}
                  alt={item.prompt}
                  loading={isCenter ? "eager" : "lazy"}
                  decoding="async"
                  fetchPriority={isCenter ? "high" : "auto"}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#080808]/88" />

                {isCenter && (
                  <>
                    <div className="frost-pill relative z-10 inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10px] text-[#F4F4F5]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#47C86D]" />
                      <span>
                        {item.width && item.height ? `${item.width} × ${item.height}` : "ORIGINAL"}
                      </span>
                    </div>

                    <div className="relative z-10 flex w-full items-center justify-between">
                      <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-[#F4F4F5]">
                        {formatShortModelBadge(item.model)}
                      </span>
                      <ArrowUpRight className="h-4 w-4 text-[#47C86D]" />
                    </div>
                  </>
                )}
              </motion.button>
            );
          })}
        </motion.div>
      )}
    </section>
  );
}
