import type { StorageAdapter } from "../storage/StorageAdapter"
import type { RealtimeProvider } from "../realtime/RealtimeProvider"

export type Experiment = {
  key: string
  variants: string[]
  weights?: number[]
  status?: "active" | "disabled"
  type?: "experiment"
  // Процент трафика (0–100), участвующего в данном эксперименте.
  // 100 или не задан — все пользователи участвуют (по умолчанию)
  // 50 — ~50% пользователей получают варианты, остальные — `null`
  // 0 — никто не участвует (все получают `null`)
  splitPercentage?: number
}

// Feature flag: вкл/выкл для доли трафика. Хранится в том же конфиге, что и эксперименты.
export type FeatureFlag = {
  type: "feature_flag"
  key: string
  status?: "active" | "disabled"
  // Процент пользователей (0–100), для которых флаг включён.
  // 100 или не задан — все; 0 — никто.
  rolloutPercentage?: number
}

// Элемент конфига: эксперимент или feature flag.
export type ConfigItem = Experiment | FeatureFlag

// Логгер для подключения своей системы логирования (Sentry, DataDog и т.д.).
export interface Logger {
  info?(message: string, context?: Record<string, unknown>): void
  warn(message: string, context?: Record<string, unknown>): void
  error(message: string, context?: Record<string, unknown>): void
}

// Провайдер переопределений (QA/админка).
export interface OverrideProvider {
  getOverride(key: string): string | boolean | null
}

export type UserData = {
  id?: string
  email?: string
  attributes?: Record<string, unknown>
}

export type VariantCallback = (variant: string | null) => void

export interface ABClientConfig {
  storage?: StorageAdapter
  realtime: RealtimeProvider
  // Включить синхронизацию состояния (user/variants) между вкладками через storage event.
  // По умолчанию true в браузере. Установите false в тестах или при кастомном storage.
  crossTabSync?: boolean
  // Опциональный логгер. Если не передан, логи не выводятся (инфраструктура для plug-in).
  logger?: Logger
  // Опциональный провайдер переопределений (QA/админка). Если передан, getVariant/isFeatureEnabled сначала проверяют его.
  override?: OverrideProvider
}

// Опциональная конфигурация при инициализации пользователя
export interface InitializeUserOptions {
  [key: string]: unknown
}

export interface WebSocketProviderOptions {
  // Включить автоматическое переподключение при разрыве соединения
  autoReconnect?: boolean
  // Максимальная задержка переподключения (мс)
  maxReconnectDelay?: number
  // Начальная задержка переподключения (мс)
  initialReconnectDelay?: number
}
