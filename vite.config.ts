import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { svelte } from "@sveltejs/vite-plugin-svelte";

export default defineConfig({
  plugins: [
    svelte(),
    viteSingleFile({
      include: ["**/*.html", "**/*.js", "**/*.ts", "**/*.css", "**/*.png", "**/*.jpg", "**/*.svg", "**/*.woff2"],
    }),
  ],
  build: {
    outDir: "dist",
    assetsInlineLimit: 0,
    minify: true,
    rollupOptions: {
      output: {
        manualChunks: undefined,
      },
    },
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
  },
  worker: {
    format: "es",
  },
  resolve: {
    dedupe: ["svelte"],
  },
});
