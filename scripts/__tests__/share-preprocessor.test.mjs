import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = readFileSync(new URL("../../apps/mobile/ios/ShareExtension/ShareExtensionPreprocessor.js", import.meta.url), "utf8");
function preprocess(metadata, title = "Document title") {
  let result;
  const context = vm.createContext({ URL, document: {
    baseURI: "https://example.com/article/",
    title,
    querySelector(selector) { return metadata[selector] ? { getAttribute: () => metadata[selector] } : null; },
  } });
  vm.runInContext(source, context);
  context.ExtensionPreprocessingJS.run({ completionFunction: value => { result = value; } });
  return result;
}

test("Safari reads the real Open Graph title, description and relative thumbnail", () => {
  const result = preprocess({ 'meta[property="og:title"]': "Article title", 'meta[property="og:description"]': "A page description", 'meta[property="og:image"]': "../cover.jpg" });
  assert.equal(result.title, "Article title");
  assert.equal(result.description, "A page description");
  assert.equal(result.image, "https://example.com/cover.jpg");
  assert.equal(result.baseURI, "https://example.com/article/");
});

test("Missing metadata keeps the document title without inventing a thumbnail", () => {
  const result = preprocess({});
  assert.equal(result.title, "Document title");
  assert.equal(result.image, undefined);
  assert.equal(result.description, undefined);
});

test("Non-web image URLs are rejected and metadata is bounded", () => {
  const result = preprocess({ 'meta[property="og:title"]': "x".repeat(400), 'meta[property="og:description"]': "y".repeat(400), 'meta[property="og:image"]': "javascript:alert(1)" });
  assert.equal(result.image, undefined);
  assert.equal(result.title.length, 300);
  assert.equal(result.description.length, 280);
});
