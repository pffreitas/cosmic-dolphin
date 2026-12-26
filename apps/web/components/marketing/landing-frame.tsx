import Link from "next/link";
import { ArrowUp } from "lucide-react";
import { Brandmark } from "@/components/brand/logo";
import { focusRing } from "@/components/ui/focus-ring";
import { LandingSignupButton } from "./landing-analytics";
import styles from "./landing-frame.module.css";

const chapters = [
  { href: "#knowledge", label: "The brief" },
  { href: "#library", label: "Your library" },
  { href: "#formats", label: "Formats" },
];

function ChapterLinks() {
  return chapters.map(({ href, label }) => <a key={href} className={focusRing} href={href}>{label}</a>);
}

function Signature({ compactOnMobile = false }: { compactOnMobile?: boolean }) {
  return <Brandmark href="#top" compactOnMobile={compactOnMobile} className={styles.signature} />;
}

export function LandingHeader() {
  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        <Signature compactOnMobile />
        <nav className={styles.account} aria-label="Account">
          <Link href="/sign-in" className={`${styles.signin} ${focusRing}`}>Sign in</Link>
          <LandingSignupButton placement="header" className={styles.signup} />
        </nav>
      </div>
    </header>
  );
}

export function LandingFooter() {
  return (
    <footer className={`${styles.footer} dark type-body-sm`}>
      <div className={styles.inner}>
        <div className={styles.columns}>
          <div className={styles.identity}><Signature /><p className="type-body">A private library for the links you save.</p></div>
          <nav aria-labelledby="footer-explore"><h2 id="footer-explore" className="type-section">Explore</h2><ChapterLinks /></nav>
          <nav aria-labelledby="footer-account">
            <h2 id="footer-account" className="type-section">Account</h2>
            <Link href="/sign-in" className={focusRing}>Sign in</Link>
            <LandingSignupButton placement="footer" className={styles.create} />
          </nav>
        </div>
        <div className={styles.base}><small className="type-label font-normal">© {new Date().getFullYear()} Cosmic Dolphin</small><a href="#top" className={focusRing}>Back to top <ArrowUp size={14} aria-hidden /></a></div>
      </div>
    </footer>
  );
}
