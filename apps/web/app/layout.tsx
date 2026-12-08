import type { ReactNode } from "react";
import Link from "next/link";
import { DisclaimerD2, Container } from "@deckbook/ui";
import { listingsSynthetic } from "../lib/launch-state";
import { publishedDocuments } from "../lib/legal-documents";
import { supportContact } from "../lib/support-contact";
// Fonts are bundled in the repo (public/fonts/v1 + fonts.css) — the build makes no
// network request for them. fonts.css sets the --next-font-* vars tokens.css reads.
import "./fonts.css";
import "./globals.css";

const PRELOAD_FONTS = ["oswald-latin", "archivo-latin", "martian-mono-latin"];

export const metadata = {
  title: "DECKBOOK — Sportfishing Crew Directory & Booking",
  description:
    "Find and book professional sportfishing crew. A marketplace — not an employer or crewing agency.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const support = supportContact();
  return (
    <html lang="en">
      <head>
        {PRELOAD_FONTS.map((name) => (
          <link
            key={name}
            rel="preload"
            href={`/fonts/v1/${name}.woff2`}
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
        ))}
      </head>
      <body>
        {/* direction contract must survive the production build as real markup */}
        <script
          type="text/x-direction-contract"
          dangerouslySetInnerHTML={{
            __html: `
THESIS: tournament weigh-in board — the directory is one monumental board of full-width rows, not a card grid; it refuses the marketplace card-shelf default.
OWN-WORLD: navy #0a1d30 field / white rows on #f6f7f8 ground; brass only for verification + primary action; Oswald condensed caps as matter, Archivo body, Martian Mono data; 2px radius; row hover inverts to navy.
STORY: a boat owner scans the board like a dockside leaderboard-that-isn't — no ranks anywhere (M-2/P-4); order is their filter, never a score. Brass seal = credentials passed admin review.
FIRST VIEWPORT: navy banner with THE CREW BOARD at clamp(40-84px), filters bar, boardhead labels, first rows with 14-day brass availability strips.
FORM: probe C (challenger), concept-seed cc54bbda index 6, artifact caf986f4.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
`,
          }}
        />
        <header className="masthead on-navy">
          <Container wide>
            <div className="masthead__row">
              <Link className="wordmark" href="/" aria-label="DECKBOOK home">
                <span className="wordmark__mark" aria-hidden="true" />
                <span className="wordmark__type" aria-hidden="true" />
              </Link>
              <nav className="masthead__nav" aria-label="Primary">
                <Link href="/directory">Directory</Link>
                <Link href="/sign-up?role=CREW">List services</Link>
                <Link href="/sign-up?role=BOAT">Book crew</Link>
                <Link href="/account">Account</Link>
              </nav>
            </div>
          </Container>
        </header>
        {children}
        <footer className="footer on-navy">
          <Container wide>
            {/* Rule D-2 — persistent on every page */}
            <DisclaimerD2 />
            {/* SOW v2 B2 / A4: links appear only for documents the client has supplied. */}
            {publishedDocuments().length > 0 && (
              <nav className="footer__docs" aria-label="Legal documents">
                {publishedDocuments().map((d) => (
                  <a key={d.key} href={`/legal/${d.key}`}>{d.title}</a>
                ))}
              </nav>
            )}
            {/* SOW v2 A4: shown only while a support address is set (lib/support-contact.ts). */}
            {support && (
              <p className="footer__support">
                Support: <a href={support.mailto}>{support.email}</a>
              </p>
            )}
            <p className="footer__legal">
              © 2026 DECKBOOK · SOUTH FLORIDA FISHERY{listingsSynthetic ? " · SYNTHETIC LISTINGS" : ""}
            </p>
          </Container>
        </footer>
      </body>
    </html>
  );
}
