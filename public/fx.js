"use strict";
// Animations only. App behaviour stays in app.js.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const root = document.documentElement;
  root.classList.add("motion");

  const bar = document.createElement("div");
  bar.className = "scrollbar";
  bar.setAttribute("aria-hidden", "true");
  document.body.append(bar);
  const hero = document.querySelector(".bri-hero");
  const onScroll = () => {
    const room = root.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${room > 0 ? scrollY / room : 0})`;
    if (hero) hero.style.rotate = `${Math.sin(scrollY / 90) * 6}deg`;
  };
  addEventListener("scroll", onScroll, {passive: true});
  addEventListener("hashchange", onScroll);
  onScroll();

  if ("IntersectionObserver" in window) {
    const watcher = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add("shown"); watcher.unobserve(e.target); }
    }), {threshold: .1});
    document.querySelectorAll(".points li, .foot").forEach((node, i) => {
      node.classList.add("reveal");
      node.style.transitionDelay = `${(i % 3) * 120}ms`;
      watcher.observe(node);
    });
  }
})();
