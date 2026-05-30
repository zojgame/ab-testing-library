import type { RealtimeProvider } from "./RealtimeProvider"
import type { ConfigItem, WebSocketProviderOptions } from "../core/types"

// Формат сообщения с обновлением конфигурации (внутренний)
interface ConfigUpdateMessage {
  type: "config_update"
  experiments: ConfigItem[]
}

const DEFAULT_OPTIONS: Required<WebSocketProviderOptions> = {
  autoReconnect: true,
  maxReconnectDelay: 30000,
  initialReconnectDelay: 1000,
}

export class WebSocketProvider implements RealtimeProvider {
  private url: string
  private options: Required<WebSocketProviderOptions>
  private ws: WebSocket | null = null
  private configUpdateCallbacks: Array<(config: ConfigItem[]) => void> = []
  private reconnectTimeoutId: ReturnType<typeof setTimeout> | null = null
  private reconnectAttempts = 0
  private isIntentionallyDisconnected = false

  constructor(url: string, options: WebSocketProviderOptions = {}) {
    this.url = url
    this.options = { ...DEFAULT_OPTIONS, ...options }
  }

  connect(): void {
    this.isIntentionallyDisconnected = false
    this.createConnection()
  }

  disconnect(): void {
    this.isIntentionallyDisconnected = true
    this.clearReconnectTimeout()
    if (this.ws) {
      this.ws.close()
      this.ws = null
    }
    this.reconnectAttempts = 0
  }

  onConfigUpdate(cb: (config: ConfigItem[]) => void): () => void {
    this.configUpdateCallbacks.push(cb)

    return () => {
      this.configUpdateCallbacks = this.configUpdateCallbacks.filter((c) => c !== cb)
    }
  }

  private createConnection(): void {
    if (this.ws?.readyState === WebSocket.CONNECTING || this.ws?.readyState === WebSocket.OPEN) {
      return
    }

    try {
      this.ws = new WebSocket(this.url)
    } catch (err) {
      console.error(`[ABClient] Failed to create WebSocket connection to "${this.url}":`, err)
      // Планируем переподключение, если разрешено
      if (!this.isIntentionallyDisconnected && this.options.autoReconnect) {
        this.scheduleReconnect()
      }
      return
    }

    this.ws.onopen = () => {
      this.reconnectAttempts = 0
    }

    this.ws.onmessage = (event: MessageEvent) => {
      this.handleMessage(event.data)
    }

    this.ws.onerror = () => {
      // Ошибки обрабатываются в onclose
    }

    this.ws.onclose = () => {
      this.ws = null
      if (!this.isIntentionallyDisconnected && this.options.autoReconnect) {
        this.scheduleReconnect()
      }
    }
  }

  private handleMessage(data: string | Blob): void {
    try {
      const parsed = this.parseMessage(data)
      if (!parsed) return

      const config = this.extractConfig(parsed)
      if (config.length > 0) {
        this.configUpdateCallbacks.forEach((cb) => {
          try {
            cb(config)
          } catch (err) {
            console.error("[ABClient] Config update callback error:", err)
          }
        })
      }
    } catch (error) {
      console.error("[ABClient] Error parsing WebSocket message:", error)
    }
  }

  private parseMessage(data: string | Blob): unknown {
    if (typeof data === "string") {
      return JSON.parse(data)
    }
    // Blob — для бинарных сообщений, здесь ожидаем JSON-строку
    return null
  }

  private extractConfig(parsed: unknown): ConfigItem[] {
    // { type: 'config_update', experiments: [] }
    if (
      parsed &&
      typeof parsed === "object" &&
      "type" in parsed &&
      (parsed as ConfigUpdateMessage).type === "config_update" &&
      Array.isArray((parsed as ConfigUpdateMessage).experiments)
    ) {
      return this.normalizeConfig((parsed as ConfigUpdateMessage).experiments)
    }

    // массив экспериментов/флагов напрямую
    if (Array.isArray(parsed)) {
      return this.normalizeConfig(parsed)
    }

    return []
  }

  private normalizeConfig(data: unknown[]): ConfigItem[] {
    return data.filter((item): item is ConfigItem => this.isValidConfigItem(item))
  }

  private isValidConfigItem(item: unknown): item is ConfigItem {
    if (item === null || typeof item !== "object" || !("key" in item)) return false
    const key = (item as ConfigItem).key
    if (typeof key !== "string" || key.trim() === "") return false
    // feature_flag
    if ((item as { type?: string }).type === "feature_flag") return true
    // experiment: must have variants array
    return "variants" in item && Array.isArray((item as { variants: unknown }).variants)
  }

  private scheduleReconnect(): void {
    this.clearReconnectTimeout()

    const delay = Math.min(
      this.options.initialReconnectDelay * Math.pow(2, this.reconnectAttempts),
      this.options.maxReconnectDelay,
    )
    this.reconnectAttempts += 1

    this.reconnectTimeoutId = setTimeout(() => {
      this.reconnectTimeoutId = null
      // Проверяем на случай, если disconnect() был вызван во время ожидания
      if (this.isIntentionallyDisconnected) return
      this.createConnection()
    }, delay)
  }

  private clearReconnectTimeout(): void {
    if (this.reconnectTimeoutId !== null) {
      clearTimeout(this.reconnectTimeoutId)
      this.reconnectTimeoutId = null
    }
  }
}
