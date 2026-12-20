import { cn } from "../../lib/cn.ts";

export type PublicIconName =
  | "arrowRight"
  | "building"
  | "checkCircle"
  | "clipboardCheck"
  | "fileText"
  | "graduationCap"
  | "layers"
  | "lineChart"
  | "lock"
  | "menu"
  | "package"
  | "receipt"
  | "rotateCcw"
  | "shieldCheck"
  | "sparkles"
  | "users"
  | "x";

interface PublicIconProps {
  name: PublicIconName;
  size?: number;
  className?: string;
}

/**
 * Minimal, consistent outline icons dedicated to the public homepage.
 * Avoids broken/duplicated paths present in the legacy dashboard icon map.
 */
export function PublicIcon({ name, size = 20, className }: PublicIconProps) {
  const props = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: cn("shrink-0", className),
    "aria-hidden": true,
  };

  switch (name) {
    case "arrowRight":
      return (
        <svg {...props}>
          <path d="M5 12h14" />
          <path d="m13 6 6 6-6 6" />
        </svg>
      );
    case "building":
      return (
        <svg {...props}>
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M9 8h1M14 8h1M9 12h1M14 12h1M9 16h6M10 21v-5h4v5" />
        </svg>
      );
    case "checkCircle":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="m8.5 12.5 2.5 2.5 4.5-5" />
        </svg>
      );
    case "clipboardCheck":
      return (
        <svg {...props}>
          <rect x="8" y="2" width="8" height="4" rx="1" />
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
          <path d="m9 14 2 2 4-4" />
        </svg>
      );
    case "fileText":
      return (
        <svg {...props}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6M8 13h8M8 17h5" />
        </svg>
      );
    case "graduationCap":
      return (
        <svg {...props}>
          <path d="m2 10 10-5 10 5-10 5-10-5z" />
          <path d="M6 12v5c3 2.5 9 2.5 12 0v-5" />
          <path d="M22 10v6" />
        </svg>
      );
    case "layers":
      return (
        <svg {...props}>
          <path d="m12 2 10 5-10 5L2 7l10-5z" />
          <path d="m2 12 10 5 10-5" />
          <path d="m2 17 10 5 10-5" />
        </svg>
      );
    case "lineChart":
      return (
        <svg {...props}>
          <path d="M3 3v18h18" />
          <path d="m7 15 4-4 4 3 5-6" />
        </svg>
      );
    case "lock":
      return (
        <svg {...props}>
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      );
    case "menu":
      return (
        <svg {...props}>
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      );
    case "package":
      return (
        <svg {...props}>
          <path d="m12 2 9 5v10l-9 5-9-5V7l9-5z" />
          <path d="m3 7 9 5 9-5M12 12v10" />
        </svg>
      );
    case "receipt":
      return (
        <svg {...props}>
          <path d="M5 3v18l2.5-1.5L10 21l2-1.5L14 21l2.5-1.5L19 21V3l-2.5 1.5L14 3l-2 1.5L10 3 7.5 4.5 5 3z" />
          <path d="M8 9h8M8 13h6" />
        </svg>
      );
    case "rotateCcw":
      return (
        <svg {...props}>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
        </svg>
      );
    case "shieldCheck":
      return (
        <svg {...props}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case "sparkles":
      return (
        <svg {...props}>
          <path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z" />
        </svg>
      );
    case "users":
      return (
        <svg {...props}>
          <circle cx="9" cy="8" r="3" />
          <path d="M3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1" />
          <circle cx="17" cy="9" r="2.5" />
          <path d="M17.5 14.5a4.5 4.5 0 0 1 3.5 4.4V20" />
        </svg>
      );
    case "x":
      return (
        <svg {...props}>
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      );
  }
}
