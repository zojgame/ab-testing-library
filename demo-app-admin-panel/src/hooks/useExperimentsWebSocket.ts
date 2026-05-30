import { useEffect, useRef, useState } from "react"
import type { ConfigItem } from "../types"

const WS_URL = "ws://localhost:3001"

export function useExperimentsWebSocket() {
  const [config, setConfig] = useState<ConfigItem[]>([])
  const [connected, setConnected] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)

  useEffect(() => {
    const ws = new WebSocket(WS_URL)

    ws.onopen = () => setConnected(true)
    ws.onclose = () => setConnected(false)
    ws.onerror = () => setConnected(false)

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data as string)
        if (data.type === "config_update" && Array.isArray(data.experiments)) {
          setConfig(data.experiments)
        }
      } catch {
        // ignore
      }
    }

    wsRef.current = ws
    return () => {
      ws.close()
      wsRef.current = null
    }
  }, [])

  const sendConfig = (next: ConfigItem[]) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: "set_experiments", experiments: next })
      )
    }
  }

  return { config, setConfig, sendConfig, connected }
}
