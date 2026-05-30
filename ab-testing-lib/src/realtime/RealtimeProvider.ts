import type { ConfigItem } from "../core/types"

export interface RealtimeProvider {
  connect(): void
  disconnect(): void
  onConfigUpdate(cb: (config: ConfigItem[]) => void): () => void
}
