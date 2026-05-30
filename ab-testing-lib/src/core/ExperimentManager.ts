import type { ConfigItem, Experiment, FeatureFlag, Logger, UserData } from "./types"
import type { StorageAdapter } from "../storage/StorageAdapter"
import { VARIANTS_STORAGE_KEY } from "../constants"

// Детерминированный хэш для назначения варианта (djb2)
function hash(str: string): number {
  let h = 5381
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) + h) ^ str.charCodeAt(i)
  }
  return Math.abs(h)
}

export class ExperimentManager {
  private experiments: Experiment[] = []
  private featureFlags: FeatureFlag[] = []
  private storage: StorageAdapter
  private logger: Logger | undefined

  constructor(storage: StorageAdapter, logger?: Logger) {
    this.storage = storage
    this.logger = logger
  }

  // Устанавливает конфигурацию: эксперименты и feature flags
  // Невалидные данные обрабатываются
  setConfig(config: ConfigItem[]): void {
    if (!Array.isArray(config)) {
      this.logger?.warn("[ABClient] setConfig() received non-array config, ignoring", {
        received: typeof config,
      })
      return
    }

    const validExperiments: Experiment[] = []
    const validFlags: FeatureFlag[] = []

    for (const item of config) {
      if (this.isFeatureFlag(item)) {
        if (this.isValidFeatureFlag(item) && item.status !== "disabled") {
          validFlags.push(item)
        } else if (!this.isValidFeatureFlag(item)) {
          this.logger?.warn("[ABClient] Invalid feature flag in config, skipping", { item })
        }
        continue
      }

      if (!this.isValidExperiment(item)) {
        this.logger?.warn("[ABClient] Invalid experiment in config, skipping", { item })
        continue
      }

      if (item.status !== "disabled") {
        validExperiments.push(item)
      }
    }

    this.experiments = validExperiments
    this.featureFlags = validFlags
  }

  // Обратная совместимость: установить только эксперименты
  setExperiments(experiments: Experiment[]): void {
    this.setConfig(experiments as ConfigItem[])
  }

  private isFeatureFlag(item: unknown): item is FeatureFlag {
    return (
      item !== null && typeof item === "object" && (item as FeatureFlag).type === "feature_flag"
    )
  }

  private isValidFeatureFlag(item: unknown): item is FeatureFlag {
    return (
      item !== null &&
      typeof item === "object" &&
      (item as FeatureFlag).type === "feature_flag" &&
      "key" in item &&
      typeof (item as FeatureFlag).key === "string" &&
      (item as FeatureFlag).key.trim() !== ""
    )
  }

  // Проверяет, что объект является валидным экспериментом
  private isValidExperiment(item: unknown): item is Experiment {
    if (this.isFeatureFlag(item)) return false
    return (
      item !== null &&
      typeof item === "object" &&
      "key" in item &&
      typeof (item as Experiment).key === "string" &&
      (item as Experiment).key.trim() !== "" &&
      "variants" in item &&
      Array.isArray((item as Experiment).variants) &&
      (item as Experiment).variants.length > 0 &&
      (item as Experiment).variants.every((v) => typeof v === "string")
    )
  }

  // Возвращает вариант пользователя для эксперимента
  // Детерминированно: hash(userId + experimentKey)
  // Учитывает weights и splitPercentage из конфига эксперимента
  // Sticky assignment: если у пользователя уже есть сохранённый вариант
  // и он всё ещё валиден — возвращает его, не пересчитывая split
  // Если конфиг экспериментов ещё не загружен (this.experiments пуст)
  // делает fallback на сохранённые варианты из storage (rehydration)
  getVariant(experimentKey: string, user: UserData | null): string | null {
    const cached = this.storage.get<Record<string, string | null>>(VARIANTS_STORAGE_KEY)
    const experiment = this.experiments.find((e) => e.key === experimentKey)

    if (experiment) {
      if (experiment.status === "disabled") return null
      if (experiment.variants.length === 0) return null

      const userId = user?.id ?? "anonymous"
      return this.assignVariant(userId, experiment, cached?.[experimentKey])
    }

    // Fallback: конфиг ещё не получен по WebSocket — rehydrate из storage
    return cached?.[experimentKey] ?? null
  }

  // Пересчитывает варианты для всех активных экспериментов и feature flags, сохраняет в storage
  // Для флагов в storage пишется "on" | "off" (или null при rollout 0)
  // Sticky assignment: если у пользователя уже есть сохранённый вариант/флаг
  // и он валиден — сохраняется без пересчёта
  recalcVariants(user: UserData | null): void {
    const cached = this.storage.get<Record<string, string | null>>(VARIANTS_STORAGE_KEY) ?? {}
    const variants: Record<string, string | null> = {}
    const userId = user?.id ?? "anonymous"

    for (const experiment of this.experiments) {
      if (experiment.status === "disabled") {
        variants[experiment.key] = null
      } else {
        variants[experiment.key] = this.assignVariant(userId, experiment, cached[experiment.key])
      }
    }

    for (const flag of this.featureFlags) {
      if (flag.status === "disabled") {
        variants[flag.key] = null
      } else {
        variants[flag.key] = this.assignFeatureFlag(userId, flag, cached[flag.key])
      }
    }

    this.storage.set<Record<string, string | null>>(VARIANTS_STORAGE_KEY, variants)
  }

  // Назначает значение feature flag: "on" или "off"
  // Sticky только для "on": раз фича включена — не отключаем при уменьшении rollout.
  // Для "off" пересчитываем — при увеличении rollout (2% → 99%) пользователи получат "on".
  private assignFeatureFlag(
    userId: string,
    flag: FeatureFlag,
    cached?: string | null,
  ): "on" | "off" | null {
    const pct = flag.rolloutPercentage ?? 100
    if (pct <= 0) return null
    if (pct >= 100) return "on"

    if (cached === "on") return cached

    const seed = hash(`${userId}:split:${flag.key}`)
    const bucket = seed % 100
    return bucket < pct ? "on" : "off"
  }

  // Возвращает, включён ли feature flag для пользователя
  getFeatureEnabled(flagKey: string, user: UserData | null): boolean {
    const cached = this.storage.get<Record<string, string | null>>(VARIANTS_STORAGE_KEY)
    const flag = this.featureFlags.find((f) => f.key === flagKey)

    if (flag) {
      if (flag.status === "disabled") return false
      const value = this.assignFeatureFlag(user?.id ?? "anonymous", flag, cached?.[flagKey])
      return value === "on"
    }

    return cached?.[flagKey] === "on"
  }

  hasFeatureFlag(key: string): boolean {
    return this.featureFlags.some((f) => f.key === key)
  }

  getFeatureFlagKeys(): string[] {
    return this.featureFlags.map((f) => f.key)
  }

  // Есть ли загруженный конфиг (эксперименты и/или флаги)
  hasConfig(): boolean {
    return this.experiments.length > 0 || this.featureFlags.length > 0
  }

  // Проверяет, загружен ли конфиг экспериментов
  // Используется для определения: отсутствие варианта — это неизвестный ключ
  // или конфиг просто ещё не пришёл по WebSocket
  hasExperiments(): boolean {
    return this.experiments.length > 0
  }

  // Проверяет, существует ли эксперимент с данным ключом в текущем конфиге
  hasExperiment(key: string): boolean {
    return this.experiments.some((e) => e.key === key)
  }

  // Возвращает ключи всех загруженных экспериментов
  // Используется в warning-сообщениях для подсказки разработчику
  getExperimentKeys(): string[] {
    return this.experiments.map((e) => e.key)
  }

  // Назначает вариант пользователю для конкретного эксперимента
  private assignVariant(
    userId: string,
    experiment: Experiment,
    cachedVariant?: string | null,
  ): string | null {
    // Sticky assignment: сохраняем ранее назначенный вариант
    // Если пользователь уже участвует в эксперименте и его вариант
    // всё ещё валиден — не пересчитываем. Предотвращает «скакание» UI
    // при уменьшении splitPercentage
    if (cachedVariant && experiment.variants.includes(cachedVariant)) {
      return cachedVariant
    }

    // --- Traffic allocation check ---
    const splitPercentage = experiment.splitPercentage
    if (splitPercentage !== undefined && splitPercentage < 100) {
      // splitPercentage = 0  → никто не участвует
      // splitPercentage = 50 → участвует ~50% пользователей
      const splitSeed = hash(`${userId}:split:${experiment.key}`)
      const bucket = splitSeed % 100 // 0..99
      if (bucket >= splitPercentage) {
        return null
      }
    }

    // --- Variant assignment ---
    const seed = hash(`${userId}:${experiment.key}`)

    let weights = experiment.weights

    if (
      !weights ||
      weights.length !== experiment.variants.length ||
      weights.some((w) => typeof w !== "number" || w < 0)
    ) {
      weights = experiment.variants.map(() => 1)
    }

    const totalWeight = weights.reduce((a, b) => a + b, 0)

    if (totalWeight <= 0) return experiment.variants[0]

    let variantBucket = seed % totalWeight

    for (let i = 0; i < experiment.variants.length; i++) {
      variantBucket -= weights[i]

      if (variantBucket < 0) return experiment.variants[i]
    }

    return experiment.variants[experiment.variants.length - 1]
  }
}
