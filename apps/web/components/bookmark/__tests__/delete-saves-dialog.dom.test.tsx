import * as React from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { fireEvent, screen, waitFor } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DeleteSavesDialog } from "@/components/bookmark/delete-saves-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
function render(element: React.ReactElement) {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(element));
}
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
});

function Page({ onDelete = () => {} }: { onDelete?: () => void }) {
  const [titles, setTitles] = React.useState<string[] | null>(null);
  return (
    <>
      <button onClick={() => setTitles(["Tides", "Maps"])}>Delete both</button>
      <DropdownMenu>
        <DropdownMenuTrigger>More</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={() => setTitles(["Tides"])}>Delete…</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DeleteSavesDialog
        titles={titles}
        onClose={() => setTitles(null)}
        onDelete={() => {
          onDelete();
          setTitles(null);
        }}
      />
    </>
  );
}

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });

describe("DeleteSavesDialog", () => {
  it("puts the keyboard back on the button that opened it", async () => {
    render(<Page />);
    const opener = screen.getByRole("button", { name: "Delete both" });
    opener.focus();
    act(() => void fireEvent.click(opener));
    expect(screen.getByRole("dialog", { name: "Delete 2 saves?" })).toBeTruthy();
    act(() => void fireEvent.click(screen.getByRole("button", { name: "Cancel" })));
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it("puts the keyboard back on the menu button when a menu item opened it", async () => {
    render(<Page />);
    const more = screen.getByRole("button", { name: "More" });
    more.focus();
    act(() => void fireEvent.keyDown(more, { key: "Enter" }));
    await settle();
    const item = screen.getByRole("menuitem", { name: "Delete…" });
    act(() => item.focus());
    act(() => void fireEvent.keyDown(item, { key: "Enter" }));
    await settle();
    act(() => void fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" }));
    await waitFor(() => expect(document.activeElement).toBe(more));
  });

  it("leaves a dialog with its own trigger to that trigger", async () => {
    // Safari does not focus a button on click, so focus is still elsewhere.
    render(
      <>
        <input aria-label="Elsewhere" />
        <Dialog>
          <DialogTrigger>Edit</DialogTrigger>
          <DialogContent>
            <DialogTitle>Edit profile</DialogTitle>
            <DialogDescription>Your name.</DialogDescription>
          </DialogContent>
        </Dialog>
      </>,
    );
    screen.getByLabelText("Elsewhere").focus();
    const trigger = screen.getByRole("button", { name: "Edit" });
    act(() => void fireEvent.click(trigger));
    await settle();
    act(() => void fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" }));
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("deletes once however fast it is pressed", async () => {
    const onDelete = vi.fn();
    render(<Page onDelete={onDelete} />);
    act(() => void fireEvent.click(screen.getByRole("button", { name: "Delete both" })));
    const button = screen.getByRole("button", { name: "Delete" });
    act(() => { button.click(); });
    act(() => { button.click(); });
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});
