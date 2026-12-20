import type { CSSProperties, ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { useInViewReveal } from "./useInViewReveal.ts";

interface RevealProps {
  children: ReactNode;
  /** Stagger delay in milliseconds. */
  delay?: number;
  className?: string;
  threshold?: number;
}

/**
 * Restrained one-shot scroll reveal wrapper for public homepage sections.
 * Respects prefers-reduced-motion and never permanently hides content.
 */
export function Reveal({ children, delay = 0, className, threshold }: RevealProps) {
  const { ref, visible } = useInViewReveal<HTMLDivElement>({ threshold });
  const style = delay > 0 ? ({ "--pub-delay": `${delay}ms` } as CSSProperties) : undefined;

  return (
    <div
      ref={ref}
      style={style}
      className={cn("pub-reveal", visible && "pub-reveal-visible", className)}
    >
      {children}
    </div>
  );
}
