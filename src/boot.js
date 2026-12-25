// =============================================================================
// BOOT
// =============================================================================
// Sets the theme before the first paint, from the copy of the look that
// src/view/look.js leaves in localStorage, as chrome.storage answers too late.


// LOOK APPLIER
// Applies the layout's look to the page as attributes and variables that the
// stylesheets read.
globalThis.applyLook = (look) => {
  const root = document.documentElement;
  const dark = look.theme === "dark" ||
    (look.theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  root.dataset.theme = dark ? "dark" : "light";
  root.dataset.tileStyle = look.tileStyle;
  root.dataset.scroll = look.scroll;
  root.dataset.background = look.background;
  root.dataset.search = look.searchPosition ?? "right";
  root.toggleAttribute("data-wallpaper", Boolean(look.wallpaper));
  root.toggleAttribute("data-shaded", look.backgroundShade);
  root.toggleAttribute("data-tile-blur", look.tileBlur);
  root.toggleAttribute("data-tile-backplate", look.tileBackplate);
  root.style.setProperty("--accent", look.accent);
  root.style.setProperty("--accent-dark1", look.fill);
  root.toggleAttribute("data-colored", look.backgroundColor !== "auto");
  root.style.setProperty("--background-color",
    look.backgroundColor === "accent" ? "var(--accent-dark2)" : look.backgroundColor);
};

try {
  globalThis.applyLook(JSON.parse(localStorage.getItem("look")) ?? {
    theme: "automatic", tileStyle: "metro", scroll: "horizontal", accent: "#0078d4",
    fill: "#005a9f", background: "picture", wallpaper: true, backgroundColor: "auto", backgroundShade: true,
  });
} catch {
  // Without a readable copy the page starts in the default look.
}
