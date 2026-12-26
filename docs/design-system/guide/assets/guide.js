// Theme switch, phone-width preview and specimen sizing. All guide content is static HTML.
(() => {
  const root = document.documentElement;
  const frames = () => [...document.querySelectorAll(".specimen iframe")];
  const tell = (frame) => frame.contentWindow?.postMessage({ dark: root.classList.contains("dark") }, "*");
  const setDark = (dark) => {
    root.classList.toggle("dark", dark);
    frames().forEach(tell);
  };
  let saved;
  try { saved = localStorage.getItem("guide-theme"); } catch { /* file: may refuse storage */ }
  setDark(saved ? saved === "dark" : matchMedia("(prefers-color-scheme: dark)").matches);

  addEventListener("message", (event) => {
    const frame = frames().find((candidate) => candidate.contentWindow === event.source);
    if (!frame) return;
    if (event.data.ready) tell(frame);
    if (event.data.height) frame.style.height = `${event.data.height}px`;
  });

  addEventListener("DOMContentLoaded", () => {
    const button = (label, onClick) => {
      const node = document.createElement("button");
      node.type = "button";
      node.className = "tool";
      node.textContent = label;
      node.addEventListener("click", () => onClick(node));
      return node;
    };
    document.querySelector(".guide-nav")?.append(button("Switch theme", () => {
      const dark = !root.classList.contains("dark");
      setDark(dark);
      try { localStorage.setItem("guide-theme", dark ? "dark" : "light"); } catch { /* see above */ }
    }));
    for (const figure of document.querySelectorAll(".specimen")) {
      figure.querySelector("figcaption").append(button("Phone width", (node) => {
        const narrow = figure.classList.toggle("narrow");
        node.textContent = narrow ? "Full width" : "Phone width";
      }));
      tell(figure.querySelector("iframe"));
    }
    for (const node of document.querySelectorAll("[data-replay]")) {
      node.append(button("Play", () => {
        const target = node.querySelector(".demo-toast");
        target.classList.remove("play");
        void target.offsetWidth;
        target.classList.add("play");
      }));
    }
  });
})();
