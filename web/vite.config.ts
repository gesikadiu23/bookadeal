import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development the API runs on :5080 and Vite proxies to it.
// `npm run build` writes the app into the API's wwwroot, so one ASP.NET Core process serves both.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:5080",
      "/uploads": "http://localhost:5080",
    },
  },
  build: {
    outDir: "../src/BookADeal.Api/wwwroot",
    emptyOutDir: true,
  },
});
