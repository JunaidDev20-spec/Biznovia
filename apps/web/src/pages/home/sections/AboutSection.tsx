import { PublicSection, SectionIntro } from "../../../components/public/PublicSection.tsx";
import { PublicIcon } from "../../../components/public/PublicIcons.tsx";
import { Reveal } from "../../../components/public/Reveal.tsx";
import { ABOUT_PILLARS } from "../content.ts";

export function AboutSection() {
  return (
    <PublicSection id="about" surface="white" ariaLabelledBy="about-heading">
      <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:gap-16">
        <Reveal className="lg:col-span-5">
          <SectionIntro
            id="about-heading"
            eyebrow="About Biznovia"
            title="Real-world entrepreneurship, built for schools."
            description="Biznovia gives educational institutions a dedicated environment where students learn financial literacy and business operations by running supervised pop-up ventures — not just reading about them."
          />
          <p className="mt-5 text-[15px] leading-[1.7] text-pub-ink-muted">
            Every institution operates within its own tenant-scoped workspace, uniting
            administrators, teachers, and students around structured programs, guardian
            consent governance, and transparent financial records.
          </p>
        </Reveal>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3 lg:col-span-7 lg:grid-cols-1">
          {ABOUT_PILLARS.map((pillar, idx) => (
            <Reveal key={pillar.title} delay={idx * 70}>
              <article className="pub-card-interactive flex h-full flex-col gap-4 rounded-2xl border border-pub-border bg-pub-cream/55 p-6 sm:p-7 lg:flex-row lg:items-start">
                <span className="pub-card-icon flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-pub-mint text-pub-forest">
                  <PublicIcon name={pillar.icon} size={21} />
                </span>
                <div>
                  <h3 className="font-display text-[17px] font-bold tracking-tight text-pub-forest">
                    {pillar.title}
                  </h3>
                  <p className="mt-1.5 text-[14.5px] leading-[1.65] text-pub-ink-muted">
                    {pillar.description}
                  </p>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </PublicSection>
  );
}
