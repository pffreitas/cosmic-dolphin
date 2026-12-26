import type { Metadata } from "next";

// The page is a client component, which cannot name its own tab.
export const metadata: Metadata = { title: "Sign in" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
