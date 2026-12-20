import { useState, type KeyboardEvent } from "react";
import { PublicSection, SectionIntro } from "../../../components/public/PublicSection.tsx";
import { PublicIcon } from "../../../components/public/PublicIcons.tsx";
import { Reveal } from "../../../components/public/Reveal.tsx";
import { cn } from "../../../lib/cn.ts";
import { HOW_IT_WORKS_STEPS } from "../content.ts";

export function HowItWorksSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const activeStep = HOW_IT_WORKS_STEPS[activeIndex] ?? HOW_IT_WORKS_STEPS[0]!;

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const { key } = event;
    let nextIndex: number | null = null;
    if (key === "ArrowRight" || key === "ArrowDown") {
      nextIndex = (index + 1) % HOW_IT_WORKS_STEPS.length;
    } else if (key === "ArrowLeft" || key === "ArrowUp") {
      nextIndex = (index - 1 + HOW_IT_WORKS_STEPS.length) % HOW_IT_WORKS_STEPS.length;
    } else if (key === "Home") {
      nextIndex = 0;
    } else if (key === "End") {
      nextIndex = HOW_IT_WORKS_STEPS.length - 1;
    }
    if (nextIndex === null) return;

    event.preventDefault();
    setActiveIndex(nextIndex);
    const nextStep = HOW_IT_WORKS_STEPS[nextIndex]!;
    document.getElementById(`workflow-tab-${nextStep.number}`)?.focus();
  };

  return (
    <PublicSection id="how-it-works" surface="sage" ariaLabelledBy="how-heading">
      <Reveal>
        <SectionIntro
          id="how-heading"
          eyebrow="How It Works"
          title="From academic setup to live student operations."
          description="Select any stage to inspect how institutions, teachers, and students collaborate through the supervised entrepreneurship cycle."
          align="center"
        />
      </Reveal>

      <Reveal delay={80} className="mt-12 lg:mt-14">
        {/* Interactive 4-stage tab selector */}
        <div
          role="tablist"
          aria-label="Biznovia institutional workflow stages"
          className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
        >
          {HOW_IT_WORKS_STEPS.map((step, index) => {
            const selected = index === activeIndex;
            return (
              <button
                key={step.number}
                id={`workflow-tab-${step.number}`}
                role="tab"
                type="button"
                aria-selected={selected}
                aria-controls={`workflow-panel-${step.number}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveIndex(index)}
                onKeyDown={(e) => handleKeyDown(e, index)}
                className={cn(
                  "group relative flex flex-col overflow-hidden rounded-2xl border p-5 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pub-forest",
                  selected
                    ? "border-pub-forest bg-pub-forest text-white shadow-[0_14px_30px_-16px_rgba(23,70,51,0.45)]"
                    : "border-pub-forest/12 bg-white text-pub-ink hover:border-pub-forest/35",
                )}
              >
                {/* Lime active bar */}
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-x-0 top-0 h-1 bg-pub-lime transition-opacity duration-200",
                    selected ? "opacity-100" : "opacity-0 group-hover:opacity-50",
                  )}
                />

                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={cn(
                      "font-display text-[26px] font-extrabold leading-none tracking-tight",
                      selected ? "text-pub-lime" : "text-pub-forest",
                    )}
                  >
                    {step.number}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                      selected
                        ? "bg-white/14 text-white"
                        : "bg-pub-mint/70 text-pub-forest",
                    )}
                  >
                    {step.role}
                  </span>
                </div>

                <span
                  className={cn(
                    "mt-4 font-display text-[16px] font-bold leading-snug tracking-tight",
                    selected ? "text-white" : "text-pub-forest",
                  )}
                >
                  {step.title}
                </span>
              </button>
            );
          })}
        </div>

        {/* Smooth detail panel for selected stage */}
        <div
          id={`workflow-panel-${activeStep.number}`}
          role="tabpanel"
          aria-labelledby={`workflow-tab-${activeStep.number}`}
          className="mt-5 rounded-2xl border border-pub-forest/12 bg-white p-6 shadow-[0_10px_28px_-18px_rgba(23,70,51,0.22)] sm:p-8"
        >
          <div
            key={activeStep.number}
            className="pub-panel-enter grid grid-cols-1 items-start gap-8 lg:grid-cols-12"
          >
            <div className="lg:col-span-6">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center rounded-full bg-pub-forest px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-pub-lime">
                  Stage {activeStep.number} of 04
                </span>
                <span className="rounded-full bg-pub-mint/75 px-3 py-1 text-[11px] font-semibold text-pub-forest">
                  {activeStep.role}
                </span>
              </div>
              <h3 className="mt-4 font-display text-[1.45rem] font-bold leading-snug tracking-tight text-pub-forest sm:text-[1.7rem]">
                {activeStep.title}
              </h3>
              <p className="mt-3 text-[15px] leading-[1.7] text-pub-ink-muted">
                {activeStep.description}
              </p>
            </div>

            <div className="rounded-xl border border-pub-border/80 bg-pub-cream/55 p-5 lg:col-span-6">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-pub-ink-muted">
                Key Stage Activities
              </p>
              <ul className="mt-3.5 space-y-3">
                {activeStep.actions.map((action) => (
                  <li
                    key={action}
                    className="flex items-start gap-2.5 text-[14px] leading-snug text-pub-ink"
                  >
                    <span
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-pub-lime/75 text-pub-forest"
                      aria-hidden="true"
                    >
                      <PublicIcon name="checkCircle" size={13} />
                    </span>
                    <span>{action}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </Reveal>
    </PublicSection>
  );
}
