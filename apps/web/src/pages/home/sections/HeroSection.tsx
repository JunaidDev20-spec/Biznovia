import type { CSSProperties } from "react";
import { PublicIcon } from "../../../components/public/PublicIcons.tsx";
import { AUDIENCE_LABELS } from "../content.ts";
import { HeroInteractivePreview } from "./HeroInteractivePreview.tsx";

export function HeroSection() {
  return (
    <section
      id="home"
      aria-labelledby="hero-heading"
      className="relative overflow-hidden bg-pub-cream scroll-mt-[72px]"
    >
      {/* Subtle decorative sage/lime glow — hidden motion on small screens */}
      <div
        aria-hidden="true"
        className="pub-float-slow pointer-events-none absolute -right-24 -top-24 hidden h-80 w-80 rounded-full bg-pub-mint/45 blur-3xl md:block"
      />
      <div
        aria-hidden="true"
        className="pub-float-slow pointer-events-none absolute -bottom-28 -left-24 hidden h-72 w-72 rounded-full bg-pub-lime/20 blur-3xl md:block"
        style={{ animationDelay: "-5s" }}
      />

      <div className="relative mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10 xl:gap-14">
          {/* Left column: headline, copy, CTAs, audience labels */}
          <div className="lg:col-span-5 xl:col-span-6">
            <span
              className="pub-enter-up inline-flex items-center gap-2 rounded-full border border-pub-forest/15 bg-pub-white/80 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-pub-forest shadow-xs"
            >
              <span className="h-2 w-2 rounded-full bg-pub-lime ring-2 ring-pub-forest/20" aria-hidden="true" />
              Supervised School Entrepreneurship
            </span>

            <h1
              id="hero-heading"
              style={{ "--pub-delay": "60ms" } as CSSProperties}
              className="pub-enter-up mt-6 font-display text-[2.2rem] font-extrabold leading-[1.08] tracking-[-0.03em] text-pub-forest sm:text-[3rem] lg:text-[3.15rem] xl:text-[3.6rem]"
            >
              Building tomorrow&apos;s entrepreneurs, today.
            </h1>

            <p
              style={{ "--pub-delay": "120ms" } as CSSProperties}
              className="pub-enter-up mt-6 max-w-xl text-[15.5px] leading-[1.7] text-pub-ink-muted sm:text-[17.5px]"
            >
              A digital platform that brings financial literacy and entrepreneurship to life
              through supervised, real-world experiences in schools.
            </p>

            {/* Primary & Secondary CTAs */}
            <div
              style={{ "--pub-delay": "180ms" } as CSSProperties}
              className="pub-enter-up mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4"
            >
              <a
                href="#contact"
                className="group inline-flex h-12 items-center justify-center gap-2 rounded-full bg-pub-forest px-7 text-[15px] font-semibold text-white shadow-[0_10px_24px_-8px_rgba(23,70,51,0.5)] transition-all duration-150 hover:bg-pub-forest-deep active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pub-forest"
              >
                Get Started
                <PublicIcon
                  name="arrowRight"
                  size={17}
                  className="transition-transform duration-150 group-hover:translate-x-0.5"
                />
              </a>

              <a
                href="#product"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-pub-forest/25 bg-white/75 px-7 text-[15px] font-semibold text-pub-forest transition-all duration-150 hover:border-pub-forest/50 hover:bg-white active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pub-forest"
              >
                Explore Platform
              </a>
            </div>

            {/* Audience labels */}
            <div
              style={{ "--pub-delay": "240ms" } as CSSProperties}
              className="pub-enter-up mt-8 flex flex-wrap items-center gap-x-5 gap-y-2.5 border-t border-pub-forest/12 pt-6"
              aria-label="Target audiences"
            >
              {AUDIENCE_LABELS.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  className="inline-flex items-center gap-2 rounded-full text-[13px] font-semibold text-pub-forest/90 transition-colors hover:text-pub-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pub-forest"
                >
                  <span
                    className="flex h-4 w-4 items-center justify-center rounded-full bg-pub-lime/70 text-pub-forest"
                    aria-hidden="true"
                  >
                    <PublicIcon name="checkCircle" size={12} />
                  </span>
                  {item.label}
                </a>
              ))}
            </div>
          </div>

          {/* Right column: interactive illustrative product dashboard preview */}
          <div className="lg:col-span-7 xl:col-span-6">
            <HeroInteractivePreview />
          </div>
        </div>
      </div>
    </section>
  );
}
