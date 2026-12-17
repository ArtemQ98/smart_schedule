import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": "http://127.0.0.1:8080" } },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "react",
              test: /node_modules\/(react|react-dom|scheduler)\//,
              priority: 3,
            },
            {
              name: "controls",
              test: /node_modules\/@rc-component\//,
              priority: 2,
            },
            { name: "antd", test: /node_modules\/antd\//, priority: 1 },
          ],
        },
      },
    },
  },
});
