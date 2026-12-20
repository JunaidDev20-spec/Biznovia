import { useState, type CSSProperties, type KeyboardEvent } from "react";
import { BrandLogo } from "../../../components/brand/BrandLogo.tsx";
import { cn } from "../../../lib/cn.ts";
import { HERO_PREVIEW_TABS } from "../content.ts";

const TONE_CLASSES: Record<"mint" | "sage" | "cream", string> = {
  mint: "bg-pub-mint/80 text-pub-forest",
  sage: "bg-pub-sage text-pub-forest",
  cream: "bg-pub-cream text-pub-ink-muted",
};

/**
 * Interactive illustrative preview of implemented Biznovia student modules.
 * Completely decoupled from authentication and API state; uses neutral placeholders only.
 */
export function HeroInteractivePreview() {
  const [activeId, setActiveId] = useState<(typeof HERO_PREVIEW_TABS)[number]["id"]>("dashboard");

  const activeIndex = HERO_PREVIEW_TABS.findIndex((tab) => tab.id === activeId);
  const activeTab = HERO_PREVIEW_TABS[activeIndex] ?? HERO_PREVIEW_TABS[0]!;

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const { key } = event;
    let nextIndex: number | null = null;
    if (key === "ArrowDown" || key === "ArrowRight") {
      nextIndex = (index + 1) % HERO_PREVIEW_TABS.length;
    } else if (key === "ArrowUp" || key === "ArrowLeft") {
      nextIndex = (index - 1 + HERO_PREVIEW_TABS.length) % HERO_PREVIEW_TABS.length;
    } else if (key === "Home") {
      nextIndex = 0;
    } else if (key === "End") {
      nextIndex = HERO_PREVIEW_TABS.length - 1;
    }
    if (nextIndex === null) return;

    event.preventDefault();
    const next = HERO_PREVIEW_TABS[nextIndex]!;
    setActiveId(next.id);
    document.getElementById(`hero-preview-tab-${next.id}`)?.focus();
  };

  return (
    <figure className="pub-enter-up w-full" style={{ "--pub-delay": "120ms" } as CSSProperties}>
      <div className="overflow-hidden rounded-2xl border border-pub-border bg-white shadow-[0_24px_60px_-20px_rgba(23,70,51,0.22),0_4px_16px_-4px_rgba(23,70,51,0.08)]">
        {/* Window chrome */}
        <div className="flex items-center justify-between border-b border-pub-border/80 bg-[#F7F6F0] px-4 py-2.5">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-pub-forest/25" />
            <span className="h-2.5 w-2.5 rounded-full bg-pub-forest/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-pub-forest/15" />
          </div>
          <span className="truncate px-3 text-[11px] font-medium text-pub-ink-muted">
            {activeTab.moduleTitle}
          </span>
          <span className="rounded-full bg-pub-mint/70 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-pub-forest">
            Illustrative
          </span>
        </div>

        {/* Interactive shell */}
        <div className="grid grid-cols-1 sm:grid-cols-[164px_1fr]">
          {/* Sidebar navigation tabs */}
          <div className="flex flex-col gap-2.5 bg-pub-forest p-3 text-white sm:gap-3 sm:p-3.5">
            <div className="hidden border-b border-white/10 pb-2.5 sm:block">
              <BrandLogo variant="full" surface="dark" size="xs" />
            </div>

            <div
              role="tablist"
              aria-label="Illustrative Biznovia workspace modules"
              className="flex gap-1.5 overflow-x-auto pb-0.5 sm:flex-col sm:gap-1 sm:overflow-visible sm:pb-0"
            >
              {HERO_PREVIEW_TABS.map((tab, idx) => {
                const selected = tab.id === activeTab.id;
                return (
                  <button
                    key={tab.id}
                    id={`hero-preview-tab-${tab.id}`}
                    role="tab"
                    type="button"
                    aria-selected={selected}
                    aria-controls={`hero-preview-panel-${tab.id}`}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setActiveId(tab.id)}
                    onKeyDown={(e) => handleKeyDown(e, idx)}
                    className={cn(
                      "relative flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-2.5 py-1.5 text-left text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-pub-lime sm:w-full",
                      selected
                        ? "bg-white/14 text-white"
                        : "text-white/65 hover:bg-white/8 hover:text-white",
                    )}
                  >
                    {selected && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-1 left-0 hidden w-[2.5px] rounded-r-full bg-pub-lime sm:block"
                      />
                    )}
                    <span
                      aria-hidden="true"
                      className={cn(
                        "h-1.5 w-1.5 shrink-0 rounded-full transition-colors duration-150",
                        selected ? "bg-pub-lime" : "bg-white/30",
                      )}
                    />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active preview panel */}
          <div
            id={`hero-preview-panel-${activeTab.id}`}
            role="tabpanel"
            aria-labelledby={`hero-preview-tab-${activeTab.id}`}
            className="min-h-[348px] bg-[#FAFAF6] p-4 sm:p-5"
          >
            <div key={activeTab.id} className="pub-panel-enter">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-pub-ink-muted">
                    Student Workspace
                  </p>
                  <p className="mt-0.5 font-display text-[15px] font-bold tracking-tight text-pub-forest">
                    {activeTab.moduleTitle}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-pub-border bg-white px-2.5 py-1 text-[10px] font-semibold text-pub-forest">
                  <span className="h-1.5 w-1.5 rounded-full bg-pub-forest" aria-hidden="true" />
                  {activeTab.subtitle}
                </span>
              </div>

              {/* Staggered metric placeholder cards — zero fabricated values */}
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                {activeTab.metrics.map((metric, idx) => (
                  <div
                    key={metric.label}
                    style={{ "--pub-delay": `${idx * 45}ms` } as CSSProperties}
                    className="pub-enter-up rounded-xl border border-pub-border/80 bg-white p-3"
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-pub-ink-muted">
                      {metric.label}
                    </p>
                    <p className="mt-1.5 font-display text-[18px] font-bold leading-none text-pub-forest">
                      —
                    </p>
                    <p className="mt-1 text-[10px] text-pub-ink-muted/90">{metric.hint}</p>
                  </div>
                ))}
              </div>

              {/* Optional purely structural chart bars on Reports tab */}
              {activeTab.chartBars ? (
                <div className="mt-3.5 rounded-xl border border-pub-border/80 bg-white p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-pub-forest">
                      {activeTab.rowsTitle}
                    </p>
                    <span className="text-[9.5px] text-pub-ink-muted">Shape only</span>
                  </div>
                  <div
                    className="mt-3 flex h-20 items-end justify-between gap-2 border-b border-pub-border/70 px-1 pb-1"
                    aria-hidden="true"
                  >
                    {activeTab.chartBars.map((bar, idx) => (
                      <div key={bar.label} className="flex flex-1 flex-col items-center gap-1">
                        <div
                          className={cn(
                            "pub-bar-grow w-full max-w-[34px] rounded-t-md",
                            idx % 2 === 0 ? "bg-pub-forest" : "bg-pub-mint",
                          )}
                          style={
                            {
                              height: `${Math.round((bar.heightPct / 100) * 56)}px`,
                              "--pub-delay": `${idx * 60}ms`,
                            } as CSSProperties
                          }
                        />
                        <span className="text-[9px] font-medium text-pub-ink-muted">
                          {bar.label}
                        </span>
                      </div>
                    ))}
                  </div>
                  {activeTab.chartNote && (
                    <p className="mt-2 text-[9.5px] text-pub-ink-muted">{activeTab.chartNote}</p>
                  )}
                </div>
              ) : (
                <div className="mt-3.5 rounded-xl border border-pub-border/80 bg-white p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-pub-forest">
                      {activeTab.rowsTitle}
                    </p>
                    <span className="text-[10px] text-pub-ink-muted">Sample statuses</span>
                  </div>
                  <ul className="mt-2.5 space-y-2">
                    {activeTab.rows.map((row) => (
                      <li
                        key={row.label}
                        className="flex items-center justify-between gap-2 rounded-lg border border-pub-border/60 bg-[#FAFAF6] px-2.5 py-2"
                      >
                        <span className="truncate text-[11px] font-medium text-pub-ink">
                          {row.label}
                        </span>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-semibold",
                            TONE_CLASSES[row.tone],
                          )}
                        >
                          {row.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <figcaption className="mt-3 text-center text-[12px] text-pub-ink-muted">
        Interactive illustrative preview — switch modules on the left. No live or fabricated data.
      </figcaption>
    </figure>
  );
}
