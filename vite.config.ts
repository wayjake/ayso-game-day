import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig(({ command }) => ({
  plugins: [tailwindcss(), reactRouter(), tsconfigPaths()],
  // Bundle Phosphor into the server build so only the icons we use ship.
  // Left external, the server loads every icon at startup (about 850 ms of
  // a 1.3 s import), which lands on each Vercel cold start. Build only: in
  // dev, Vite would transform every icon file on the first SSR request.
  ssr: command === "build" ? { noExternal: ["@phosphor-icons/react"] } : {},
}));
