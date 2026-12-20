import type { ReactNode } from "react";
import { cn } from "../../lib/cn.ts";

export type PublicSurface = "cream" | "white" | "sage" | "forest";

const SURFACE_CLASSES: Record<PublicSurface, string> = {
  cream: "bg-pub-cream text-pub-ink",
  white: "bg-pub-white text-pub-ink",
  sage: "bg-pub-sage text-pub-ink",
  forest: "bg-pub-forest text-white",
};

interface PublicSectionProps {
  id?: string;
  surface: PublicSurface;
  className?: string;
  containerClassName?: string;
  ariaLabelledBy?: string;
  children: ReactNode;
}

export function PublicSection({
  id,
  surface,
  className,
  containerClassName,
  ariaLabelledBy,
  children,
}: PublicSectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={ariaLabelledBy}
      className={cn(
        "scroll-mt-[72px] py-16 sm:py-20 lg:py-24",
        SURFACE_CLASSES[surface],
        className,
      )}
    >
      <div className={cn("mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8", containerClassName)}>
        {children}
      </div>
    </section>
  );
}

interface SectionIntroProps {
  id?: string;
  eyebrow: string;
  title: string;
  description?: string;
  align?: "left" | "center";
  tone?: "light" | "dark";
  className?: string;
}

export function SectionIntro({
  id,
  eyebrow,
  title,
  description,
  align = "left",
  tone = "light",
  className,
}: SectionIntroProps) {
  const isCenter = align === "center";
  const isDark = tone === "dark";

  return (
    <div
      className={cn(
        isCenter ? "mx-auto max-w-2xl text-center" : "max-w-2xl",
        className,
      )}
    >
      <span
        className={cn(
          "inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em]",
          isDark
            ? "border border-pub-lime/40 bg-pub-lime/10 text-pub-lime"
            : "bg-pub-mint/70 text-pub-forest",
        )}
      >
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            isDark ? "bg-pub-lime" : "bg-pub-forest",
          )}
          aria-hidden="true"
        />
        {eyebrow}
      </span>

      <h2
        id={id}
        className={cn(
          "mt-4 font-display text-[1.85rem] font-bold leading-[1.15] tracking-[-0.025em] sm:text-[2.25rem] lg:text-[2.5rem]",
          isDark ? "text-white" : "text-pub-forest",
        )}
      >
        {title}
      </h2>

      {description && (
        <p
          className={cn(
            "mt-4 text-[15px] leading-[1.68] sm:text-base",
            isDark ? "text-white/80" : "text-pub-ink-muted",
          )}
        >
          {description}
        </p>
      )}
    </div>
  );
}
