import { cn } from "../../../lib/cn.ts";
import { BrandLogo } from "../../../components/brand/BrandLogo.tsx";
import type { ShowcaseView } from "../content.ts";

interface ProductPreviewFrameProps {
  view: ShowcaseView;
  /** Optional real screenshot to swap in later without changing layout. */
  imageSrc?: string;
  imageAlt?: string;
  className?: string;
  caption?: string;
}

const TONE_CLASSES: Record<"mint" | "sage" | "cream", string> = {
  mint: "bg-pub-mint/80 text-pub-forest",
  sage: "bg-pub-sage text-pub-forest",
  cream: "bg-pub-cream text-pub-ink-muted",
};

/**
 * High-craft illustrative preview modeled on Biznovia's real workspace shell.
 * Deliberately uses neutral placeholders (no fabricated revenue, counts, or KPIs).
 */
export function ProductPreviewFrame({
  view,
  imageSrc,
  imageAlt,
  className,
  caption = "Illustrative interface preview — sample layout, no live data",
}: ProductPreviewFrameProps) {
  return (
    <figure className={cn("w-full", className)}>
      <div className="overflow-hidden rounded-2xl border border-pub-border bg-white shadow-[0_24px_60px_-20px_rgba(23,70,51,0.22),0_4px_16px_-4px_rgba(23,70,51,0.08)]">
        {/* Window chrome */}
        <div className="flex items-center justify-between border-b border-pub-border/80 bg-[#F7F6F0] px-4 py-2.5">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-pub-forest/25" />
            <span className="h-2.5 w-2.5 rounded-full bg-pub-forest/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-pub-forest/15" />
          </div>
          <span className="truncate px-3 text-[11px] font-medium text-pub-ink-muted">
            {view.workspaceLabel}
          </span>
          <span className="rounded-full bg-pub-mint/70 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-pub-forest">
            Preview
          </span>
        </div>

        {imageSrc ? (
          <img
            src={imageSrc}
            alt={imageAlt ?? `${view.workspaceLabel} screenshot`}
            className="block w-full object-cover"
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-[172px_1fr]" aria-hidden="true">
            {/* Simulated Biznovia sidebar */}
            <div className="hidden flex-col gap-3 bg-pub-forest p-3.5 text-white sm:flex">
              <div className="border-b border-white/10 pb-2.5">
                <BrandLogo variant="full" surface="dark" size="xs" />
              </div>
              <ul className="space-y-1">
                {view.navItems.slice(0, 6).map((item, idx) => (
                  <li
                    key={item}
                    className={cn(
                      "relative flex items-center gap-2 rounded-md px-2 py-1.5 text-[10.5px] font-medium",
                      idx === 0 ? "bg-white/12 text-white" : "text-white/60",
                    )}
                  >
                    {idx === 0 && (
                      <span className="absolute inset-y-1 left-0 w-[2.5px] rounded-r-full bg-pub-lime" />
                    )}
                    <span
                      className={cn(
                        "h-1.5 w-1.5 shrink-0 rounded-full",
                        idx === 0 ? "bg-pub-lime" : "bg-white/30",
                      )}
                    />
                    <span className="truncate">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Main preview canvas */}
            <div className="bg-[#FAFAF6] p-4 sm:p-5">
              {/* Top canvas header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-pub-ink-muted">
                    {view.tabLabel}
                  </p>
                  <p className="mt-0.5 font-display text-[15px] font-bold tracking-tight text-pub-forest">
                    {view.workspaceLabel}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-pub-border bg-white px-2.5 py-1 text-[10px] font-semibold text-pub-forest">
                  <span className="h-1.5 w-1.5 rounded-full bg-pub-forest" />
                  Illustrative Layout
                </span>
              </div>

              {/* 4 metric placeholder cards (zero fabricated figures) */}
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                {view.metrics.map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-xl border border-pub-border/80 bg-white p-3"
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-pub-ink-muted">
                      {metric.label}
                    </p>
                    <p className="mt-1.5 font-display text-[18px] font-bold leading-none text-pub-forest">
                      —
                    </p>
                    <p className="mt-1 text-[10px] text-pub-ink-muted/85">{metric.hint}</p>
                  </div>
                ))}
              </div>

              {/* Abstract bar pattern — purely structural, no numeric claim */}
              <div className="mt-3.5 rounded-xl border border-pub-border/80 bg-white p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-pub-forest">
                    {view.queueTitle}
                  </p>
                  <span className="text-[10px] text-pub-ink-muted">Sample statuses</span>
                </div>
                <ul className="mt-2.5 space-y-2">
                  {view.queueItems.map((item) => (
                    <li
                      key={item.label}
                      className="flex items-center justify-between gap-2 rounded-lg border border-pub-border/60 bg-[#FAFAF6] px-2.5 py-2"
                    >
                      <span className="truncate text-[11px] font-medium text-pub-ink">
                        {item.label}
                      </span>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-semibold",
                          TONE_CLASSES[item.tone],
                        )}
                      >
                        {item.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>

      <figcaption className="mt-3 text-center text-[12px] text-pub-ink-muted">
        {caption}
      </figcaption>
    </figure>
  );
}
