import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { BrandLogo } from "../brand/BrandLogo.tsx";
import { useAuth } from "../../lib/useAuth.ts";
import { getRoleHome } from "../../lib/routes.ts";
import { cn } from "../../lib/cn.ts";
import { PublicIcon } from "./PublicIcons.tsx";

const NAV_LINKS = [
  { label: "Home", href: "#home" },
  { label: "About", href: "#about" },
  { label: "Product", href: "#product" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Contact", href: "#contact" },
] as const;

export function PublicNavbar() {
  const { user, loading } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        toggleRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  const dashboardPath = user ? getRoleHome(user.role) : null;
  const showDashboardCta = !loading && Boolean(dashboardPath);

  const linkClasses =
    "pub-nav-link whitespace-nowrap text-[14px] font-medium text-white/85 transition-colors duration-150 hover:text-pub-lime focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-pub-lime rounded-sm";

  const ctaArrowClasses = "transition-transform duration-150 group-hover:translate-x-0.5";

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/12 bg-pub-forest">
      <div className="mx-auto flex h-[72px] w-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-6 lg:px-8">
        {/* Column 1: Brand logo (left) */}
        <div className="flex items-center justify-self-start">
          <Link
            to="/#home"
            aria-label="Biznovia home"
            className="inline-flex items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-pub-lime"
            onClick={() => setMenuOpen(false)}
          >
            <BrandLogo variant="full" surface="dark" size="sm" />
          </Link>
        </div>

        {/* Column 2: Centered primary navigation (desktop) */}
        <nav
          aria-label="Primary"
          className="hidden items-center justify-center gap-6 justify-self-center lg:flex xl:gap-8"
        >
          {NAV_LINKS.map((item) => (
            <a key={item.href} href={item.href} className={linkClasses}>
              {item.label}
            </a>
          ))}
        </nav>

        {/* Column 3: Auth actions (right, desktop) */}
        <div className="hidden items-center gap-4 justify-self-end lg:flex">
          {loading ? (
            <span
              aria-hidden="true"
              className="h-10 w-32 rounded-full bg-white/10"
            />
          ) : showDashboardCta && dashboardPath ? (
            <Link
              to={dashboardPath}
              className="group inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-pub-lime px-5 text-[13.5px] font-semibold text-pub-forest transition-all duration-150 hover:bg-pub-lime-hover active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pub-lime"
            >
              Go to Dashboard
              <PublicIcon name="arrowRight" size={15} className={ctaArrowClasses} />
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="pub-nav-link whitespace-nowrap rounded-md px-2 py-1.5 text-[14px] font-medium text-white/90 transition-colors duration-150 hover:text-pub-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pub-lime"
              >
                Sign In
              </Link>
              <a
                href="#contact"
                className="group inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-pub-lime px-5 text-[13.5px] font-semibold text-pub-forest transition-all duration-150 hover:bg-pub-lime-hover active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pub-lime"
              >
                Get Started
                <PublicIcon name="arrowRight" size={15} className={ctaArrowClasses} />
              </a>
            </>
          )}
        </div>

        {/* Mobile menu trigger */}
        <button
          ref={toggleRef}
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-controls="public-mobile-menu"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-white transition-all duration-150 hover:bg-white/10 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pub-lime lg:hidden"
        >
          <PublicIcon name={menuOpen ? "x" : "menu"} size={20} />
        </button>
      </div>

      {/* Mobile slide-down drawer */}
      <div
        id="public-mobile-menu"
        aria-hidden={!menuOpen}
        inert={!menuOpen}
        className={cn(
          "overflow-hidden border-t border-white/10 bg-pub-forest-deep transition-[max-height,opacity] duration-200 ease-out lg:hidden",
          menuOpen ? "max-h-[420px] opacity-100" : "max-h-0 opacity-0 pointer-events-none",
        )}
      >
        <nav aria-label="Mobile" className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="block rounded-lg px-3 py-2.5 text-[15px] font-medium text-white/90 transition-colors hover:bg-white/10 hover:text-pub-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pub-lime"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-white/10 pt-4">
            {loading ? (
              <span
                aria-hidden="true"
                className="h-11 w-full rounded-full bg-white/10"
              />
            ) : showDashboardCta && dashboardPath ? (
              <Link
                to={dashboardPath}
                onClick={() => setMenuOpen(false)}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-pub-lime px-5 text-sm font-semibold text-pub-forest transition-colors hover:bg-pub-lime-hover"
              >
                Go to Dashboard
                <PublicIcon name="arrowRight" size={16} />
              </Link>
            ) : (
              <>
                <a
                  href="#contact"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-pub-lime px-5 text-sm font-semibold text-pub-forest transition-colors hover:bg-pub-lime-hover"
                >
                  Get Started
                  <PublicIcon name="arrowRight" size={16} />
                </a>
                <Link
                  to="/login"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex h-11 w-full items-center justify-center rounded-full border border-white/25 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                >
                  Sign In
                </Link>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
