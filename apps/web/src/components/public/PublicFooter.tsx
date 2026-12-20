import { Link } from "react-router-dom";
import { BrandLogo } from "../brand/BrandLogo.tsx";

const NAV_LINKS = [
  { label: "Home", href: "#home" },
  { label: "About", href: "#about" },
  { label: "Product", href: "#product" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Contact", href: "#contact" },
] as const;

const AUDIENCE_LINKS = [
  { label: "For Institutions", href: "#benefits" },
  { label: "For Teachers", href: "#benefits" },
  { label: "For Students", href: "#benefits" },
] as const;

export function PublicFooter() {
  const year = new Date().getFullYear();
  const linkClass =
    "text-[14px] text-white/75 transition-colors duration-150 hover:text-pub-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pub-lime rounded-sm";

  return (
    <footer className="border-t border-white/12 bg-pub-forest text-white">
      <div className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand summary */}
          <div className="space-y-4">
            <Link
              to="/#home"
              aria-label="Biznovia home"
              className="inline-flex items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-pub-lime"
            >
              <BrandLogo variant="full" surface="dark" size="sm" />
            </Link>
            <p className="max-w-xs text-[14px] leading-relaxed text-white/72">
              Bringing financial literacy and entrepreneurship to life through supervised,
              real-world experiences inside educational institutions.
            </p>
          </div>

          {/* Navigation */}
          <div>
            <h3 className="font-display text-[13px] font-semibold uppercase tracking-[0.12em] text-pub-lime">
              Navigation
            </h3>
            <ul className="mt-4 space-y-2.5">
              {NAV_LINKS.map((item) => (
                <li key={item.href}>
                  <a href={item.href} className={linkClass}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Workspaces / Audiences */}
          <div>
            <h3 className="font-display text-[13px] font-semibold uppercase tracking-[0.12em] text-pub-lime">
              Built For
            </h3>
            <ul className="mt-4 space-y-2.5">
              {AUDIENCE_LINKS.map((item) => (
                <li key={item.label}>
                  <a href={item.href} className={linkClass}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Platform access */}
          <div>
            <h3 className="font-display text-[13px] font-semibold uppercase tracking-[0.12em] text-pub-lime">
              Platform Access
            </h3>
            <p className="mt-4 text-[14px] leading-relaxed text-white/72">
              Accounts are provisioned through participating schools. Students join via
              teacher-issued invitations.
            </p>
            <div className="mt-5">
              <Link
                to="/login"
                className="inline-flex h-10 items-center justify-center rounded-full border border-white/25 px-5 text-[13.5px] font-semibold text-white transition-colors duration-150 hover:border-pub-lime hover:text-pub-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pub-lime"
              >
                Sign In to Workspace
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/12 pt-6 text-[13px] text-white/60 sm:flex-row sm:items-center sm:justify-between">
          <p>&copy; {year} Biznovia. All rights reserved.</p>
          <p>Supervised school entrepreneurship platform.</p>
        </div>
      </div>
    </footer>
  );
}
