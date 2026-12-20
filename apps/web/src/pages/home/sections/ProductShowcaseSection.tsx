import { useState, type KeyboardEvent } from "react";
import { PublicSection, SectionIntro } from "../../../components/public/PublicSection.tsx";
import { PublicIcon } from "../../../components/public/PublicIcons.tsx";
import { Reveal } from "../../../components/public/Reveal.tsx";
import { cn } from "../../../lib/cn.ts";
import { SHOWCASE_VIEWS } from "../content.ts";
import { ProductPreviewFrame } from "./ProductPreviewFrame.tsx";

export function ProductShowcaseSection() {
  const [activeId, setActiveId] = useState<(typeof SHOWCASE_VIEWS)[number]["id"]>("student");

  const activeIndex = SHOWCASE_VIEWS.findIndex((view) => view.id === activeId);
  const activeView = SHOWCASE_VIEWS[activeIndex] ?? SHOWCASE_VIEWS[0]!;

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const { key } = event;
    let nextIndex: number | null = null;
    if (key === "ArrowRight") {
      nextIndex = (index + 1) % SHOWCASE_VIEWS.length;
    } else if (key === "ArrowLeft") {
      nextIndex = (index - 1 + SHOWCASE_VIEWS.length) % SHOWCASE_VIEWS.length;
    } else if (key === "Home") {
      nextIndex = 0;
    } else if (key === "End") {
      nextIndex = SHOWCASE_VIEWS.length - 1;
    }
    if (nextIndex === null) return;

    event.preventDefault();
    const next = SHOWCASE_VIEWS[nextIndex]!;
    setActiveId(next.id);
    document.getElementById(`showcase-tab-${next.id}`)?.focus();
  };

  return (
    <PublicSection surface="white" ariaLabelledBy="showcase-heading">
      <Reveal>
        <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-end">
          <SectionIntro
            id="showcase-heading"
            eyebrow="Product Showcase"
            title="Explore the three workspaces inside Biznovia."
            description="Switch between roles to see how real platform modules support students, teachers, and institution administrators."
          />

          {/* Accessible role tablist */}
          <div
            role="tablist"
            aria-label="Biznovia role workspaces"
            className="flex flex-wrap gap-2 rounded-full border border-pub-border bg-pub-cream p-1.5"
          >
            {SHOWCASE_VIEWS.map((view, idx) => {
              const selected = view.id === activeView.id;
              return (
                <button
                  key={view.id}
                  id={`showcase-tab-${view.id}`}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls={`showcase-panel-${view.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveId(view.id)}
                  onKeyDown={(e) => handleKeyDown(e, idx)}
                  className={cn(
                    "rounded-full px-4 py-2 text-[13px] font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pub-forest",
                    selected
                      ? "bg-pub-forest text-white shadow-xs"
                      : "text-pub-forest/80 hover:text-pub-forest",
                  )}
                >
                  {view.tabLabel}
                </button>
              );
            })}
          </div>
        </div>
      </Reveal>

      <Reveal delay={70}>
        <div
          id={`showcase-panel-${activeView.id}`}
          role="tabpanel"
          aria-labelledby={`showcase-tab-${activeView.id}`}
          className="mt-10 lg:mt-12"
        >
          <div
            key={activeView.id}
            className="pub-panel-enter grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12"
          >
            <div className="lg:col-span-5">
              <span className="text-[12px] font-semibold uppercase tracking-[0.14em] text-pub-ink-muted">
                {activeView.workspaceLabel}
              </span>
              <h3 className="mt-2 font-display text-[1.6rem] font-bold leading-snug tracking-tight text-pub-forest sm:text-[1.85rem]">
                {activeView.title}
              </h3>
              <p className="mt-3 text-[15px] leading-[1.7] text-pub-ink-muted">
                {activeView.description}
              </p>

              <ul className="mt-6 space-y-3">
                {activeView.highlights.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-[14.5px] leading-snug text-pub-ink"
                  >
                    <span
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-pub-lime/75 text-pub-forest"
                      aria-hidden="true"
                    >
                      <PublicIcon name="checkCircle" size={13} />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-7">
              <ProductPreviewFrame
                view={activeView}
                caption={`Illustrative ${activeView.tabLabel.toLowerCase()} preview — no live figures`}
              />
            </div>
          </div>
        </div>
      </Reveal>
    </PublicSection>
  );
}
