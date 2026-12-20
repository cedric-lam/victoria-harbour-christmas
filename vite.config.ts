import { defineConfig } from "vite";

// A relative base, so the built site works from any path: at the root for `vite preview`, and under
// /victoria-harbour-christmas/ on GitHub Pages. `vite` (dev) still serves from the root.
export default defineConfig({
  base: "./",
});
