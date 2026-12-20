import { PublicSection, SectionIntro } from "../../../components/public/PublicSection.tsx";
import { PublicIcon } from "../../../components/public/PublicIcons.tsx";
import { Reveal } from "../../../components/public/Reveal.tsx";
import { CORE_FEATURES } from "../content.ts";

export function CoreFeaturesSection() {
  return (
    <PublicSection id="product" surface="white" ariaLabelledBy="features-heading">
      <Reveal>
        <SectionIntro
          id="features-heading"
          eyebrow="Core Platform"
          title="Everything required to run supervised student ventures."
          description="Purpose-built modules connect institution governance, educator oversight, and hands-on student business workflows."
          align="center"
        />
      </Reveal>

      <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:mt-14 lg:grid-cols-3">
        {CORE_FEATURES.map((feature, idx) => (
          <Reveal key={feature.title} delay={(idx % 3) * 65} className="h-full">
            <article className="pub-card-interactive flex h-full flex-col rounded-2xl border border-pub-border bg-pub-cream/40 p-6 sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <span className="pub-card-icon flex h-11 w-11 items-center justify-center rounded-xl bg-pub-forest text-pub-lime">
                  <PublicIcon name={feature.icon} size={20} />
                </span>
                <span className="rounded-full bg-pub-sage/85 px-2.5 py-1 text-[10.5px] font-semibold text-pub-forest">
                  {feature.audience}
                </span>
              </div>

              <h3 className="mt-5 font-display text-[18px] font-bold tracking-tight text-pub-forest">
                {feature.title}
              </h3>
              <p className="mt-2.5 text-[14.5px] leading-[1.66] text-pub-ink-muted">
                {feature.description}
              </p>
            </article>
          </Reveal>
        ))}
      </div>
    </PublicSection>
  );
}
