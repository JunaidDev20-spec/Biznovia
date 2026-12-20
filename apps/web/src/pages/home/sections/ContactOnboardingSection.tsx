import { Link } from "react-router-dom";
import { PublicSection, SectionIntro } from "../../../components/public/PublicSection.tsx";
import { PublicIcon } from "../../../components/public/PublicIcons.tsx";
import { Reveal } from "../../../components/public/Reveal.tsx";
import { ONBOARDING_STEPS } from "../content.ts";

export function ContactOnboardingSection() {
  return (
    <PublicSection id="contact" surface="white" ariaLabelledBy="contact-heading">
      <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:gap-14">
        <Reveal className="lg:col-span-5">
          <SectionIntro
            id="contact-heading"
            eyebrow="Institution Onboarding"
            title="How schools get started with Biznovia."
            description="Biznovia does not use open public self-registration. Workspaces are provisioned per educational institution to maintain student safety and clear oversight."
          />

          <div className="mt-8 rounded-2xl border border-pub-border bg-pub-cream/65 p-6">
            <h3 className="font-display text-[16px] font-bold text-pub-forest">
              Already have an account?
            </h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-pub-ink-muted">
              Institution administrators, teachers, and invited students can sign in directly
              to their assigned workspace.
            </p>
            <div className="mt-5">
              <Link
                to="/login"
                className="group inline-flex h-11 items-center justify-center gap-2 rounded-full bg-pub-forest px-6 text-[14px] font-semibold text-white transition-all duration-150 hover:bg-pub-forest-deep active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pub-forest"
              >
                Sign In to Biznovia
                <PublicIcon
                  name="arrowRight"
                  size={16}
                  className="transition-transform duration-150 group-hover:translate-x-0.5"
                />
              </Link>
            </div>
          </div>
        </Reveal>

        <div className="lg:col-span-7">
          <ol className="space-y-4">
            {ONBOARDING_STEPS.map((step, index) => (
              <Reveal key={step.title} delay={index * 70}>
                <li className="pub-card-interactive flex items-start gap-4 rounded-2xl border border-pub-border bg-[#FAFAF6] p-6">
                  <span className="pub-card-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pub-sage font-display text-[15px] font-extrabold text-pub-forest">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="font-display text-[17px] font-bold tracking-tight text-pub-forest">
                      {step.title}
                    </h3>
                    <p className="mt-1.5 text-[14.5px] leading-[1.65] text-pub-ink-muted">
                      {step.description}
                    </p>
                  </div>
                </li>
              </Reveal>
            ))}
          </ol>

          <Reveal delay={180}>
            <p className="mt-5 text-[13.5px] leading-relaxed text-pub-ink-muted">
              Students joining an active school program should use the invitation provided by
              their teacher. Institutional onboarding inquiries should be coordinated directly
              through your school&apos;s Biznovia administrator or program representative.
            </p>
          </Reveal>
        </div>
      </div>
    </PublicSection>
  );
}
