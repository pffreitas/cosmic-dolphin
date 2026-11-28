import Module from "node:module";
import path from "node:path";

/**
 * One React for the whole test process.
 *
 * Web renders with React 18 from its own node_modules; mobile's React 19 sits
 * at the workspace root beside hoisted packages such as react-redux and
 * use-sync-external-store. Next aliases React for the real build; this does
 * the same for CommonJS requires the Vite aliases cannot reach.
 */
const own = path.resolve(__dirname, "node_modules");
type Resolve = (request: string, ...rest: unknown[]) => string;
const resolver = Module as unknown as { _resolveFilename: Resolve };
const resolve = resolver._resolveFilename;
resolver._resolveFilename = function (request: string, ...rest: unknown[]) {
  const pinned = /^react(-dom)?(\/|$)/.test(request) ? path.join(own, request) : request;
  return resolve.call(this, pinned, ...rest);
};
