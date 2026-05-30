import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"

export default defineConfig({
  plugins: [
    react(),
    {
      name: "reload-on-lib-change",
      handleHotUpdate({ file, server }) {
        if (file.includes("ab-testing-lib/dist")) {
          server.ws.send({ type: "full-reload" })
          return []
        }
      },
    },
  ],
  optimizeDeps: {
    exclude: ["ab-testing-lib"],
  },
  server: {
    watch: {
      ignored: ["!**/node_modules/ab-testing-lib/**"],
    },
    hmr: true,
  },
})
