import Link from "next/link";

import { cn } from "@/lib/utils";
import { focusRing } from "@/components/ui/focus-ring";
import styles from "./logo.module.css";

/** Fixed kit masters, selected for the surrounding page/section theme. */
/* eslint-disable @next/next/no-img-element -- Fixed SVG masters need native vector sizing, not raster optimization. */
function LogoArt({ compact = false }: { compact?: boolean }) {
  const art = cn(styles.art, compact && styles.compactArt);
  return <>
    <img src="/brand/navigation-mark-charcoal.svg" width={859} height={695} alt="" aria-hidden="true" className={cn(art, "dark:hidden")} />
    <img src="/brand/navigation-mark-white.svg" width={859} height={695} alt="" aria-hidden="true" className={cn(art, "hidden dark:block")} />
  </>;
}
/* eslint-enable @next/next/no-img-element */

/** The flat symbol, with clear space inside a compact frame. */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return <span role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}
    className={cn("inline-flex size-10 shrink-0 items-center justify-center", className)}>
    <LogoArt compact />
  </span>;
}

/** One kit-compliant signature for public, auth, navigation and marketing surfaces. */
export function Brandmark({ className, href = "/", compact = false, compactOnMobile = false }: {
  className?: string; href?: string; compact?: boolean; compactOnMobile?: boolean;
}) {
  return <Link href={href} aria-label="Cosmic Dolphin home"
    className={cn(styles.signature, "min-h-11", compact && styles.compact, compactOnMobile && !compact && styles.responsive, focusRing, className)}>
    <LogoArt compact={compact} />
    {compact ? null : <span className={styles.name}>Cosmic Dolphin</span>}
  </Link>;
}

/** Preserve the sidebar's content edge while leaving space around its focus outline. */
export function NavigationBrandmark({ href = "/" }: { href?: string }) {
  return <Brandmark href={href} className={styles.navigationOffset} />;
}
