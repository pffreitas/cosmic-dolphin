// Specimens are static: they show states, they do not navigate or submit.
(() => {
  const root = document.documentElement;
  const embedded = parent !== window;
  const setDark = (dark) => {
    root.classList.toggle("dark", dark);
    root.style.colorScheme = dark ? "dark" : "light";
  };
  setDark(matchMedia("(prefers-color-scheme: dark)").matches);
  addEventListener("message", (event) => {
    if (typeof event.data?.dark === "boolean") setDark(event.data.dark);
  });
  addEventListener("click", (event) => {
    if (event.target.closest("a, button, form")) event.preventDefault();
  });
  addEventListener("DOMContentLoaded", () => {
    if (!embedded) return;
    parent.postMessage({ ready: true }, "*");
    if (!document.body.classList.contains("flow")) return;
    const report = () => parent.postMessage({ height: Math.ceil(document.body.getBoundingClientRect().height) }, "*");
    new ResizeObserver(report).observe(document.body);
    report();
  });
})();
