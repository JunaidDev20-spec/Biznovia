import { PublicSection, SectionIntro } from "../../../components/public/PublicSection.tsx";
import { PublicIcon } from "../../../components/public/PublicIcons.tsx";
import { Reveal } from "../../../components/public/Reveal.tsx";
import { AUDIENCE_BENEFITS } from "../content.ts";

export function AudienceBenefitsSection() {
  return (
    <PublicSection id="benefits" surface="cream" ariaLabelledBy="benefits-heading">
      <Reveal>
        <SectionIntro
          id="benefits-heading"
          eyebrow="Who It Serves"
          title="Dedicated workspaces for institutions, teachers, and students."
          description="Each role sees the workflows, approvals, and records relevant to its responsibilities."
          align="center"
        />
      </Reveal>

      <div className="mt-12 grid grid-cols-1 gap-6 lg:mt-14 lg:grid-cols-3">
        {AUDIENCE_BENEFITS.map((audience, idx) => (
          <Reveal key={audience.id} delay={idx * 75} className="h-full">
            <article className="pub-card-interactive flex h-full flex-col rounded-2xl border border-pub-border bg-white p-7 shadow-[0_8px_28px_-18px_rgba(23,70,51,0.2)]">
              <div className="flex items-center gap-3">
                <span className="pub-card-icon flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-pub-mint text-pub-forest">
                  <PublicIcon name={audience.icon} size={21} />
                </span>
                <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-pub-ink-muted">
                  {audience.label}
                </span>
              </div>

              <h3 className="mt-5 font-display text-[20px] font-bold leading-snug tracking-tight text-pub-forest">
                {audience.title}
              </h3>
              <p className="mt-2.5 text-[14.5px] leading-[1.65] text-pub-ink-muted">
                {audience.summary}
              </p>

              <ul className="mt-6 space-y-3 border-t border-pub-border/80 pt-5">
                {audience.points.map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-2.5 text-[14px] leading-snug text-pub-ink"
                  >
                    <PublicIcon
                      name="checkCircle"
                      size={16}
                      className="mt-0.5 text-pub-forest"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </article>
          </Reveal>
        ))}
      </div>
    </PublicSection>
  );
}
