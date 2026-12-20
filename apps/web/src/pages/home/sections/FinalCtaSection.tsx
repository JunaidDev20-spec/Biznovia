import { Link } from "react-router-dom";
import { PublicSection } from "../../../components/public/PublicSection.tsx";
import { PublicIcon } from "../../../components/public/PublicIcons.tsx";
import { Reveal } from "../../../components/public/Reveal.tsx";

export function FinalCtaSection() {
  return (
    <PublicSection
      surface="cream"
      className="py-14 sm:py-16 lg:py-20"
      ariaLabelledBy="final-cta-heading"
    >
      <Reveal>
        <div className="relative overflow-hidden rounded-[28px] bg-pub-forest px-6 py-12 text-center shadow-[0_24px_60px_-24px_rgba(23,70,51,0.45)] sm:px-12 sm:py-16 lg:px-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-pub-lime/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-pub-mint/15 blur-3xl"
          />

          <div className="relative mx-auto max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-pub-lime/40 bg-pub-lime/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-pub-lime">
              Ready to Begin
            </span>
            <h2
              id="final-cta-heading"
              className="mt-5 font-display text-[1.95rem] font-extrabold leading-[1.12] tracking-[-0.025em] text-white sm:text-[2.45rem] lg:text-[2.75rem]"
            >
              Bring supervised entrepreneurship to your school.
            </h2>
            <p className="mt-4 text-[15.5px] leading-[1.7] text-white/80">
              Learn how participating institutions configure programs, onboard teachers, and
              invite students into Biznovia.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4">
              <a
                href="#contact"
                className="group inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-pub-lime px-7 text-[15px] font-semibold text-pub-forest transition-all duration-150 hover:bg-pub-lime-hover active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pub-lime sm:w-auto"
              >
                Get Started
                <PublicIcon
                  name="arrowRight"
                  size={17}
                  className="transition-transform duration-150 group-hover:translate-x-0.5"
                />
              </a>
              <Link
                to="/login"
                className="inline-flex h-12 w-full items-center justify-center rounded-full border border-white/30 px-7 text-[15px] font-semibold text-white transition-all duration-150 hover:border-pub-lime hover:text-pub-lime active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pub-lime sm:w-auto"
              >
                Sign In
              </Link>
            </div>
          </div>
        </div>
      </Reveal>
    </PublicSection>
  );
}
