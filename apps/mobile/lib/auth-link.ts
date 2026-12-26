/** Whether a deep link is the one an email, or Google, comes back on. Nothing after the path counts. */
export function isAuthCallback(url: string) {
  return /(^|\/)auth\/callback\/?$/.test(url.split(/[?#]/)[0]);
}
