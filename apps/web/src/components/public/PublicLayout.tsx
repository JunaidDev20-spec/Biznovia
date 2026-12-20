import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { PublicNavbar } from "./PublicNavbar.tsx";
import { PublicFooter } from "./PublicFooter.tsx";

/**
 * Standalone shell for public-facing pages.
 * Intentionally decoupled from Layout.tsx and BusinessProvider so anonymous
 * visits never trigger authenticated API calls or inherit dark-theme overrides.
 */
export function PublicLayout() {
  const { hash } = useLocation();

  useEffect(() => {
    if (!hash) return;
    const id = hash.slice(1);
    const target = document.getElementById(id);
    if (!target) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth", block: "start" });
  }, [hash]);

  return (
    <div className="flex min-h-screen flex-col bg-pub-cream text-pub-ink antialiased">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-pub-lime focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-pub-forest focus:shadow-md"
      >
        Skip to main content
      </a>

      <PublicNavbar />

      <main id="main-content" className="flex-1">
        <Outlet />
      </main>

      <PublicFooter />
    </div>
  );
}
