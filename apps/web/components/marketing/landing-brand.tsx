import { Brandmark } from "@/components/brand/logo";

/** The same identity-kit artwork and live Inter name as the rest of the web app. */
export function LandingBrand() {
  return <Brandmark className="landing-brand" />;
}

export function LandingBrandSignature() {
  return <div className="landing-brand-signature"><LandingBrand /></div>;
}
