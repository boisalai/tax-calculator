import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// `base: "./"` : le site fonctionne à n'importe quelle adresse, y compris
// https://<compte>.github.io/<dépôt>/, sans rien changer ici.
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: { target: "es2022" },
  test: { include: ["tests/**/*.test.ts"] },
});
