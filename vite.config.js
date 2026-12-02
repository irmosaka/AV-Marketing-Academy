import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  root: "migration",
  base: "/AV-Marketing-Academy/",
  plugins: [react()],
  build: {
    outDir: "../dist",
    emptyOutDir: true
  }
});
