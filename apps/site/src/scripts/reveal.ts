/**
 * Scroll reveal for [data-reveal] elements (below the fold only — never use on hero/LCP content).
 * Budget: <1 KB. Starts after idle. Skipped entirely under prefers-reduced-motion.
 * Without JS (or before this runs) content is fully visible: the hidden state needs html.js-reveal.
 */
const start = () => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
  const els = [...document.querySelectorAll<HTMLElement>("[data-reveal]")].filter(
    (el) => el.getBoundingClientRect().top > innerHeight, // only things not yet seen
  );
  if (!els.length) return;
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add("is-revealed");
          io.unobserve(e.target);
        }
      }
    },
    { rootMargin: "0px 0px -10% 0px" },
  );
  els.forEach((el) => io.observe(el));
  document.documentElement.classList.add("js-reveal");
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
