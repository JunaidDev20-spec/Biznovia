import { HeroSection } from "./sections/HeroSection.tsx";
import { AboutSection } from "./sections/AboutSection.tsx";
import { HowItWorksSection } from "./sections/HowItWorksSection.tsx";
import { CoreFeaturesSection } from "./sections/CoreFeaturesSection.tsx";
import { AudienceBenefitsSection } from "./sections/AudienceBenefitsSection.tsx";
import { ProductShowcaseSection } from "./sections/ProductShowcaseSection.tsx";
import { WhyBiznoviaSection } from "./sections/WhyBiznoviaSection.tsx";
import { FinalCtaSection } from "./sections/FinalCtaSection.tsx";
import { ContactOnboardingSection } from "./sections/ContactOnboardingSection.tsx";

export default function Home() {
  return (
    <>
      <HeroSection />
      <AboutSection />
      <HowItWorksSection />
      <CoreFeaturesSection />
      <AudienceBenefitsSection />
      <ProductShowcaseSection />
      <WhyBiznoviaSection />
      <FinalCtaSection />
      <ContactOnboardingSection />
    </>
  );
}
