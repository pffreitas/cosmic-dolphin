"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * Deleting takes the highlights, comments and likes with it and has no undo,
 * so it asks first, wherever it starts.
 */
export function DeleteSavesDialog({
  titles,
  onClose,
  onDelete,
}: {
  /** The saves about to go. Null keeps the dialog closed. */
  titles: string[] | null;
  onClose: () => void;
  onDelete: () => void;
}) {
  // Kept while the dialog fades out, so its words do not change on the way.
  const [shown, setShown] = React.useState(titles ?? []);
  if (titles && titles.join("\n") !== shown.join("\n")) setShown(titles);
  const one = shown.length === 1;

  return (
    <Dialog open={titles !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {one ? "Delete this save?" : `Delete ${shown.length} saves?`}
          </DialogTitle>
          <DialogDescription>
            {one ? (
              <>
                <b className="font-medium text-fg">{shown[0]}</b> and everything
                attached to it (highlights, comments and likes) go permanently.
                Archiving keeps it searchable instead.
              </>
            ) : (
              <>
                Everything attached to them (highlights, comments and likes) goes
                permanently. Archiving keeps them searchable instead.
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button size="sm" onClick={onClose}>
            Cancel
          </Button>
          {/* Still on screen while it fades out: a second press must not delete again. */}
          <Button size="sm" variant="dangerSolid" onClick={() => titles && onDelete()}>
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
