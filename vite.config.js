import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 800, // three is ~740 KB; it is lazy-loaded behind the UI (starts at boot, in parallel)
    // Vite 8 / rolldown: manualChunks is ignored, so split with codeSplitting groups. React stays in a small
    // entry-side chunk so the UI mounts before three + r3f arrive.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler|zustand|use-sync-external-store)[\\/]/, priority: 3 },
            { name: "three", test: /node_modules[\\/]three[\\/]/, priority: 2 },
            { name: "r3f", test: /@react-three/, priority: 1 },
          ],
        },
      },
    },
  },
  test: { include: ["src/**/*.test.js"] },
});
