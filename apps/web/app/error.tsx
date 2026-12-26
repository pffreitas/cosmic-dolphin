"use client";

import * as React from "react";
import { CloudOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

/** A page that failed to draw. The frame around it stays, so the reader can leave. */
export default function PageError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <EmptyState
      role="alert"
      icon={CloudOff}
      title="This page didn't load"
      description="Something went wrong on our side."
      action={
        <Button variant="primary" onClick={reset}>
          Try again
        </Button>
      }
      className="py-24"
    />
  );
}
