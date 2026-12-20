import { PublicSection, SectionIntro } from "../../../components/public/PublicSection.tsx";
import { PublicIcon } from "../../../components/public/PublicIcons.tsx";
import { Reveal } from "../../../components/public/Reveal.tsx";
import { WHY_BIZNOVIA_ITEMS } from "../content.ts";

export function WhyBiznoviaSection() {
  return (
    <PublicSection surface="sage" ariaLabelledBy="why-heading">
      <Reveal>
        <SectionIntro
          id="why-heading"
          eyebrow="Why Biznovia"
          title="Designed for accountability, not just classroom demos."
          description="Core safeguards are built into the underlying architecture so schools can run practical entrepreneurship with confidence."
          align="center"
        />
      </Reveal>

      <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:mt-14">
        {WHY_BIZNOVIA_ITEMS.map((item, idx) => (
          <Reveal key={item.title} delay={(idx % 2) * 70} className="h-full">
            <article className="pub-card-interactive flex h-full items-start gap-5 rounded-2xl border border-pub-forest/10 bg-white p-6 shadow-[0_8px_24px_-18px_rgba(23,70,51,0.2)] sm:p-7">
              <span className="pub-card-icon flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-pub-forest text-pub-lime">
                <PublicIcon name={item.icon} size={22} />
              </span>
              <div>
                <h3 className="font-display text-[18px] font-bold tracking-tight text-pub-forest">
                  {item.title}
                </h3>
                <p className="mt-2 text-[14.5px] leading-[1.68] text-pub-ink-muted">
                  {item.description}
                </p>
              </div>
            </article>
          </Reveal>
        ))}
      </div>
    </PublicSection>
  );
}
