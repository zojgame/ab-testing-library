import { WebSocketServer } from "ws"

const PORT = 3001

/** Текущий список экспериментов и feature flags (в памяти). При сохранении из админки рассылается всем клиентам. */
let experiments = [
  { key: "checkout-button", variants: ["A", "B"], weights: [50, 50], status: "active", splitPercentage: 100 },
  { key: "pricing-tiers", variants: ["default", "highlighted"], status: "active", splitPercentage: 80 },
  { type: "feature_flag", key: "beta_ui", rolloutPercentage: 50, status: "active" },
  { type: "feature_flag", key: "new_dashboard", rolloutPercentage: 0, status: "active" },
]

function buildConfigMessage() {
  return JSON.stringify({
    type: "config_update",
    experiments,
  })
}

function broadcastConfig() {
  const msg = buildConfigMessage()
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(msg)
  }
}

const wss = new WebSocketServer({ port: PORT })

wss.on("connection", (ws) => {
  console.log("Client connected")

  // Сразу отправляем текущий конфиг (демо-приложение и админка получают актуальные эксперименты)
  ws.send(buildConfigMessage())

  ws.on("message", (raw) => {
    try {
      const data = JSON.parse(raw.toString())
      if (data.type === "set_experiments" && Array.isArray(data.experiments)) {
        experiments = normalizeExperiments(data.experiments)
        console.log("Experiments updated, broadcasting to", wss.clients.size, "clients")
        broadcastConfig()
      }
    } catch (e) {
      console.error("Invalid message:", e.message)
    }
  })

  ws.on("close", () => {
    console.log("Client disconnected")
  })
})

function isFeatureFlag(item) {
  return item && typeof item === "object" && item.type === "feature_flag"
}

function normalizeConfig(list) {
  if (!Array.isArray(list)) return []
  return list
    .filter((item) => item && typeof item === "object" && typeof item.key === "string")
    .map((item) => {
      if (isFeatureFlag(item)) {
        const pct =
          item.rolloutPercentage !== undefined &&
          item.rolloutPercentage !== null &&
          !Number.isNaN(Number(item.rolloutPercentage))
            ? Math.min(100, Math.max(0, Number(item.rolloutPercentage)))
            : 100
        return {
          type: "feature_flag",
          key: String(item.key).trim(),
          rolloutPercentage: pct,
          status: item.status === "disabled" ? "disabled" : "active",
        }
      }
      if (!Array.isArray(item.variants)) return null
      return {
        key: String(item.key).trim(),
        variants: item.variants.map((v) => String(v).trim()).filter(Boolean),
        weights:
          Array.isArray(item.weights) && item.weights.length === item.variants.length
            ? item.weights.map(Number)
            : undefined,
        status: item.status === "disabled" ? "disabled" : "active",
        splitPercentage:
          item.splitPercentage !== undefined &&
          item.splitPercentage !== null &&
          !Number.isNaN(Number(item.splitPercentage))
            ? Math.min(100, Math.max(0, Number(item.splitPercentage)))
            : undefined,
      }
    })
    .filter(Boolean)
}

function normalizeExperiments(list) {
  return normalizeConfig(list)
}

console.log(`WebSocket server running on ws://localhost:${PORT}`)
console.log("Config is sent on connect; admins can send set_experiments to update and broadcast.")
