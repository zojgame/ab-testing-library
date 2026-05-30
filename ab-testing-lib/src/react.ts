// Core + storage + realtime (re-export for one-stop import)
export { ABClient } from "./core/ABClient"
export { ABClientError } from "./core/ABClientError"
export type { ABClientErrorCode } from "./core/ABClientError"
export { LocalStorageAdapter } from "./storage/LocalStorageAdapter"
export { WebSocketProvider } from "./realtime/WebSocketProvider"
export type {
  ABClientConfig,
  ConfigItem,
  Experiment,
  FeatureFlag,
  UserData,
  VariantCallback,
  WebSocketProviderOptions,
  InitializeUserOptions,
  Logger,
  OverrideProvider,
} from "./core/types"
export type { StorageAdapter } from "./storage/StorageAdapter"
export type { RealtimeProvider } from "./realtime/RealtimeProvider"

// React bindings
export { ABProvider, useABClient } from "./react/ABProvider"
export { useExperiment } from "./react/useExperiment"
export { useFeatureFlag } from "./react/useFeatureFlag"
