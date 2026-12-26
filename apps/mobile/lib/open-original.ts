import { openBrowserAsync } from "expo-web-browser";

export const ORIGINAL_NOT_OPENED = "The original page couldn't open.";

/** Opens a saved address in the in-app browser. False when it could not, so the screen can say so. */
export async function openOriginal(url: string): Promise<boolean> {
  try {
    const { protocol } = new URL(url);
    if (protocol !== "https:" && protocol !== "http:") return false;
    await openBrowserAsync(url);
    return true;
  } catch {
    return false;
  }
}
