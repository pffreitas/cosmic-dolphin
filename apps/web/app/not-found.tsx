import type { Metadata } from "next";
import Link from "next/link";
import { Compass } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: false },
};

/** Any address with no page of its own. The mobile app says the same words. */
export default function NotFound() {
  return (
    <EmptyState
      icon={Compass}
      title="This page isn't here"
      description="The link may be old, or it may have been typed wrong."
      action={
        <Button asChild variant="primary">
          <Link href="/">Go to Home</Link>
        </Button>
      }
      className="py-24"
    />
  );
}
