class ShareExtensionPreprocessor {
  run({ completionFunction }) {
    const meta = (...selectors) => {
      for (const selector of selectors) {
        const value = document.querySelector(selector)?.getAttribute("content")?.trim();
        if (value) return value;
      }
    };
    let image;
    try {
      const value = meta('meta[property="og:image"]', 'meta[name="twitter:image"]');
      if (value) {
        const url = new URL(value, document.baseURI);
        if (["https:", "http:"].includes(url.protocol)) image = url.href;
      }
    } catch {}
    completionFunction({
      baseURI: document.baseURI,
      title: (meta('meta[property="og:title"]', 'meta[name="twitter:title"]') || document.title || "").slice(0, 300),
      description: meta('meta[property="og:description"]', 'meta[name="description"]')?.slice(0, 280),
      image,
    });
  }
}
var ExtensionPreprocessingJS = new ShareExtensionPreprocessor();
