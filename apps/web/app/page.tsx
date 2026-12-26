import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { ArrowDownRight } from "lucide-react";

import { homepage, searchDescription, searchTitle, siteName } from "@/lib/landing-seo";
import { LandingSignupButton } from "@/components/marketing/landing-analytics";
import { LandingFooter, LandingHeader } from "@/components/marketing/landing-frame";
import { FormatStudio, SampleLibrary, SampleSave } from "@/components/marketing/sample-save";
import styles from "@/components/marketing/landing.module.css";
import { SkipLink } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { createClient } from "@/utils/supabase/server";

const shareImage = new URL("reading/bookmark-manager-v0.jpg", homepage).href;
const imageAlt = "Cosmic Dolphin — Close the tabs. Keep the ideas.";

export const metadata: Metadata = {
  title: searchTitle,
  description: searchDescription,
  alternates: { canonical: homepage },
  openGraph: {
    type: "website", url: homepage, siteName, title: searchTitle, description: searchDescription,
    images: [{ url: shareImage, width: 1200, height: 630, alt: imageAlt }],
  },
  twitter: {
    card: "summary_large_image", title: searchTitle, description: searchDescription,
    images: [{ url: shareImage, alt: imageAlt }],
  },
};

const website = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: siteName,
  url: homepage,
};

export default async function Index() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect("/my/dashboard");

  return (
    <div className={styles.page} id="top">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(website) }} />
      <SkipLink />
      <LandingHeader />
      <main id="main" tabIndex={-1} className="outline-none">
        <section aria-labelledby="landing-title" className={styles.hero}>
          <div className={styles.heroInner}>
            <h1 id="landing-title">Close the tabs.<br />Keep the ideas.</h1>
            <p>Bookmark any link with Cosmic Dolphin. Get the key ideas, find them again in your own words, and explore them in the format that suits you.</p>
            <div className={styles.actions}>
              <LandingSignupButton placement="hero" className={styles.whiteButton} />
              <Button variant="ghost" size="lg" asChild className={styles.heroLink}><a href="#knowledge">Try a sample <ArrowDownRight aria-hidden /></a></Button>
            </div>
          </div>
          <picture className={styles.heroArt}>
            <source media="(max-width: 520px)" srcSet="/reading/cosmic-earthrise-mobile.webp" />
            <Image
              src="/reading/cosmic-earthrise-wide.webp"
              width={1706}
              height={768}
              sizes="100vw"
              loading="eager"
              fetchPriority="high"
              className={styles.heroPhoto}
              alt="A half-lit Earth above the lunar horizon, with a turquoise rim and faint violet starlight."
            />
          </picture>
          <span className={`${styles.heroCredit} type-label font-normal`}>Meshy artwork inspired by Bill Anders’s Earthrise</span>
        </section>

        <section id="knowledge" className={styles.chapter}>
          <div className={styles.copy}>
            <h2>Take the idea<br />with you.</h2>
            <p>Somewhere in that long article is the thing you wanted to remember. Save the link and Cosmic pulls the key points into a short brief, with the original a click away.</p>
          </div>
          <SampleSave />
        </section>

        <section id="library" className={styles.libraryBand}>
          <div className={styles.chapter}>
            <div className={styles.copy}>
              <h2>Remember a detail.<br />Find the whole thing.</h2>
              <p>Close the tab. Your save has a place in your private library. Search for the bit that stuck with you, or browse the collections Cosmic suggests. You can change the filing at any time.</p>
            </div>
            <SampleLibrary />
          </div>
        </section>

        <section id="formats" className={styles.studio}>
          <div className={styles.studioIntro}>
            <h2>One idea.<br />Four ways in.</h2>
            <p>Look closely at a photograph. Listen on a walk. Watch the moment unfold, or trace it in a diagram. Try each format with the same saved article.</p>
          </div>
          <FormatStudio />
        </section>

        <section className={styles.closing}>
          <h2>Which tab are you<br />keeping open?</h2>
          <p>Give the idea a place in your library.</p>
          <LandingSignupButton placement="closing" className="min-h-12" />
        </section>
      </main>
      <LandingFooter />
    </div>
  );
}
