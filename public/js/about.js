document.documentElement.classList.add("js");

const root = document.documentElement;
const mq = matchMedia("(prefers-color-scheme: dark)");
const saved = localStorage.getItem("th");
if (saved === "d" || saved === "l") root.dataset.theme = saved;

document.getElementById("th").onclick = () => {
  const now = root.dataset.theme ? root.dataset.theme === "d" : mq.matches;
  const next = now ? "l" : "d";
  root.dataset.theme = next;
  localStorage.setItem("th", next);
};

document.querySelectorAll("figure[data-src]").forEach((f) => {
  const kind = f.dataset.kind;
  let el;
  let done = false;
  const swap = () => {
    if (done) return;
    done = true;
    const ph = f.querySelector(".ph");
    if (ph) ph.replaceWith(el);
    if (el.tagName === "VIDEO") el.play().catch(() => {});
  };
  if (kind === "video") {
    el = document.createElement("video");
    el.muted = true;
    el.loop = true;
    el.autoplay = true;
    el.playsInline = true;
    el.preload = "metadata";
    el.setAttribute("playsinline", "");
    el.addEventListener("loadeddata", swap);
    el.src = f.dataset.src;
  } else {
    el = new Image();
    el.alt = f.dataset.alt || "";
    el.loading = "lazy";
    el.addEventListener("load", swap);
    el.src = f.dataset.src;
  }
});

document
  .querySelectorAll("pre.diff")
  .forEach((p) =>
    p.querySelectorAll("span").forEach((s, i) => s.style.setProperty("--i", i)),
  );

const targets = document.querySelectorAll("figure, pre.diff");
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add("in");
        io.unobserve(e.target);
      }),
    { threshold: 0.15 },
  );
  targets.forEach((t) => io.observe(t));
} else targets.forEach((t) => t.classList.add("in"));
