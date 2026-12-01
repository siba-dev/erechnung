import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig({
  root: "src",
  server: { fs: { allow: [".."] } }, // KoSIT files live in spec/, outside of src/
  plugins: [viteSingleFile()], // produces a single HTML file that runs on double-click
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    minify: false, // keep it readable so anyone can review the embedded code
    rollupOptions: { input: "src/erechnung.html" },
  },
});
