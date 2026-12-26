/**
 * Scroll reveal for [data-reveal] elements (below the fold only — never use on hero/LCP content).
 * Budget: <1 KB. Starts after idle. Skipped entirely under prefers-reduced-motion.
 * Without JS (or before this runs) content is fully visible: only blocks marked .reveal-wait are hidden.
 */
const start = () => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
  // The observer's first report says where each block is, without forcing a synchronous layout
  // (getBoundingClientRect on every block cost ~300 ms of main thread on the home page).
  const seen = new WeakSet<Element>();
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!seen.has(e.target)) {
          seen.add(e.target);
          // Any part already on screen (or scrolled past): leave it alone. Fully below the fold: hide until it arrives.
          if (e.boundingClientRect.top < innerHeight) io.unobserve(e.target);
          else e.target.classList.add("reveal-wait");
        } else if (e.isIntersecting) {
          e.target.classList.remove("reveal-wait");
          io.unobserve(e.target);
        }
      }
    },
    { rootMargin: "0px 0px -10% 0px" },
  );
  document.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));
};

/** Pause the marquee while it's off-screen (the budget allows one continuous animation, only when visible). */
const marquee = () => {
  const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle("is-offscreen", !e.isIntersecting)));
  document.querySelectorAll("[data-marquee]").forEach((el) => io.observe(el));
};

("requestIdleCallback" in window ? requestIdleCallback : (cb: () => void) => setTimeout(cb, 200))(() => {
  start();
  if ("IntersectionObserver" in window) marquee();
});
