import { StorageAdapter } from "../storage/StorageAdapter"
import { RealtimeProvider } from "../realtime/RealtimeProvider"
import { UserManager } from "./UserManager"
import { ExperimentManager } from "./ExperimentManager"
import { SubscriptionManager } from "./SubscriptionManager"
import { ABClientError } from "./ABClientError"
import { LocalStorageAdapter } from "../storage/LocalStorageAdapter"
import { USER_STORAGE_KEY, VARIANTS_STORAGE_KEY } from "../constants"
import { UserData, ABClientConfig, InitializeUserOptions } from "./types"

export class ABClient {
  private storage: StorageAdapter
  private realtime: RealtimeProvider
  private userManager: UserManager
  private experimentManager: ExperimentManager
  private subscriptionManager: SubscriptionManager
  private logger: ABClientConfig["logger"]
  private override: ABClientConfig["override"]
  private unsubscribeFromRealtime: (() => void) | null = null
  private storageListener: ((e: StorageEvent) => void) | null = null
  private destroyed = false

  constructor(config: ABClientConfig) {
    if (!config?.realtime) {
      throw new ABClientError(
        "INVALID_CONFIG",
        "ABClient requires a realtime provider. " +
          "Pass { realtime: new WebSocketProvider(url) } in config.",
      )
    }

    this.storage = config.storage ?? new LocalStorageAdapter()
    this.realtime = config.realtime
    this.logger = config.logger
    this.override = config.override
    this.userManager = new UserManager()
    this.experimentManager = new ExperimentManager(this.storage, config.logger)
    this.subscriptionManager = new SubscriptionManager()

    // Восстановление пользователя из storage при старте — isUserInitialized() и getVariant() сразу отражают сохранённое состояние
    const savedUser = this.storage.get<UserData>(USER_STORAGE_KEY)
    if (savedUser?.id) {
      this.userManager.setUserFromSync(savedUser)
      this.notifyAllSubscribers()
    }

    // Подписка на обновления конфигурации (регистрируем ДО connect,
    // чтобы не пропустить первое сообщение при мгновенном соединении)
    this.unsubscribeFromRealtime = this.realtime.onConfigUpdate((config) => {
      // После destroy() callback от realtime может ещё прийти — игнорируем
      if (this.destroyed) return

      this.experimentManager.setConfig(config)
      // Если пользователь уже инициализирован, пересчитываем варианты
      const user = this.userManager.getUser()
      if (user) {
        this.recalcAndNotifyVariants()
      }
    })

    // Подключаемся к realtime. Если connect() упадёт — клиент остаётся
    // рабочим: варианты будут rehydrate из storage, realtime просто не подключится.
    try {
      this.realtime.connect()
    } catch (err) {
      this.logger?.error("[ABClient] Failed to connect to realtime provider", { error: err })
    }

    // Синхронизация между вкладками: при изменении user/variants в другой вкладке
    // обновляем состояние и уведомляем подписчиков.
    const crossTabSync = config.crossTabSync !== false
    if (crossTabSync && typeof window !== "undefined") {
      this.storageListener = (e: StorageEvent) => this.handleStorageEvent(e)
      window.addEventListener("storage", this.storageListener)
    }
  }

  // ---------------------------------------------------------------------------
  // Guard-методы: валидация состояния перед выполнением операций
  // ---------------------------------------------------------------------------

  // Бросает ошибку, если клиент уже уничтожен через destroy()
  private ensureNotDestroyed(): void {
    if (this.destroyed) {
      throw new ABClientError(
        "CLIENT_DESTROYED",
        "ABClient has been destroyed. Create a new instance to continue.",
      )
    }
  }

  // Бросает ошибку, если пользователь не инициализирован
  private ensureUserInitialized(methodName: string): void {
    if (!this.userManager.getUser()) {
      throw new ABClientError(
        "USER_NOT_INITIALIZED",
        `${methodName}() called before initializeUser(). ` + `Call client.initializeUser() first.`,
      )
    }
  }

  // Бросает ошибку, если ключ эксперимента/флага пустой или не строка
  private validateKey(key: string): void {
    if (!key || typeof key !== "string" || key.trim() === "") {
      throw new ABClientError(
        "INVALID_EXPERIMENT_KEY",
        `Key must be a non-empty string, got: ${JSON.stringify(key)}`,
      )
    }
  }

  private validateExperimentKey(experimentKey: string): void {
    this.validateKey(experimentKey)
  }

  // ---------------------------------------------------------------------------
  // Публичные методы
  // ---------------------------------------------------------------------------

  // Проверяет, инициализирован ли пользователь.
  // Позволяет разработчику проверить состояние без try/catch:
  //   if (client.isUserInitialized()) {
  //     const variant = client.getVariant('experiment-1')
  //   }
  isUserInitialized(): boolean {
    return this.userManager.getUser() !== null
  }

  /** Возвращает данные текущего пользователя или null, если пользователь не инициализирован. */
  getUser(): UserData | null {
    this.ensureNotDestroyed()
    return this.userManager.getUser()
  }

  initializeUser(data: UserData, options?: InitializeUserOptions): void {
    this.ensureNotDestroyed()

    // 1. Проверяем, есть ли уже сохраненный пользователь в storage
    const savedUser = this.storage.get<UserData>(USER_STORAGE_KEY)

    // 2. Определяем, с какими данными инициализировать пользователя
    if (data.id) {
      // ID передан явно
      if (savedUser && savedUser.id === data.id) {
        // Тот же пользователь — восстанавливаем из storage (сохраняем атрибуты)
        this.userManager.initializeUser(savedUser, options)
      } else {
        // Новый или другой пользователь
        this.userManager.initializeUser(data, options)
      }
    } else {
      // ID не передан — нужно восстановить из storage или сгенерировать
      if (savedUser && savedUser.id) {
        // В storage уже есть пользователь с ID — подставляем его
        this.userManager.initializeUser({ ...data, id: savedUser.id }, options)
      } else {
        // Ни в data, ни в storage нет ID — UserManager сгенерирует автоматически
        this.userManager.initializeUser(data, options)
      }
    }

    // 3. Получаем инициализированного пользователя (с гарантированным ID)
    const user = this.userManager.getUser()
    if (!user) {
      throw new ABClientError("USER_NOT_INITIALIZED", "Failed to initialize user — internal error.")
    }

    // 4. Сохраняем пользователя в storage (включая сгенерированный ID)
    this.storage.set<UserData>(USER_STORAGE_KEY, user)

    // 5. Пересчитываем варианты и уведомляем подписчиков
    this.recalcAndNotifyVariants()
  }

  updateUser(userData: UserData, options?: { reassignVariant?: boolean }): void {
    this.ensureNotDestroyed()
    this.ensureUserInitialized("updateUser")

    this.userManager.updateUser(userData)
    const updatedUser = this.userManager.getUser()
    if (!updatedUser) {
      throw new ABClientError("USER_NOT_INITIALIZED", "Failed to update user — internal error.")
    }

    this.storage.set<UserData>(USER_STORAGE_KEY, updatedUser)

    if (options?.reassignVariant) {
      this.recalcAndNotifyVariants()
    }
  }

  getVariant(experimentKey: string): string | null {
    this.ensureNotDestroyed()
    this.validateExperimentKey(experimentKey)
    this.ensureUserInitialized("getVariant")

    const overrideValue = this.override?.getOverride(experimentKey)
    if (typeof overrideValue === "string") return overrideValue

    const user = this.userManager.getUser()
    const variant = this.experimentManager.getVariant(experimentKey, user)

    if (variant === null && this.experimentManager.hasExperiments()) {
      if (!this.experimentManager.hasExperiment(experimentKey)) {
        const available = this.experimentManager.getExperimentKeys()
        this.logger?.warn(
          `[ABClient] Unknown experiment key "${experimentKey}". ` +
            (available.length > 0
              ? `Available experiments: ${available.join(", ")}`
              : `No experiments loaded.`),
          { experimentKey, available },
        )
      }
    }

    return variant
  }

  // Проверяет, включён ли feature flag для текущего пользователя.
  // Сначала проверяется override (QA/админка), затем конфиг флагов.
  isFeatureEnabled(featureKey: string): boolean {
    this.ensureNotDestroyed()
    this.validateKey(featureKey)
    this.ensureUserInitialized("isFeatureEnabled")

    const overrideValue = this.override?.getOverride(featureKey)
    if (typeof overrideValue === "boolean") return overrideValue

    const user = this.userManager.getUser()
    const enabled = this.experimentManager.getFeatureEnabled(featureKey, user)

    if (!enabled && this.experimentManager.hasConfig()) {
      if (!this.experimentManager.hasFeatureFlag(featureKey)) {
        const available = this.experimentManager.getFeatureFlagKeys()
        this.logger?.warn(
          `[ABClient] Unknown feature flag "${featureKey}". ` +
            (available.length > 0
              ? `Available flags: ${available.join(", ")}`
              : `No feature flags loaded.`),
          { featureKey, available },
        )
      }
    }

    return enabled
  }

  subscribe(experimentKey: string, cb: (variant: string | null) => void): () => void {
    this.ensureNotDestroyed()
    this.validateExperimentKey(experimentKey)

    if (typeof cb !== "function") {
      throw new ABClientError(
        "INVALID_CONFIG",
        `subscribe() callback must be a function, got: ${typeof cb}`,
      )
    }

    // subscribe() НЕ требует инициализированного пользователя.
    // Подписка — это регистрация колбэка: "уведомь меня, когда вариант изменится".
    // Когда позже вызовется initializeUser() → recalcAndNotifyVariants(),
    // все подписчики получат актуальные варианты.
    return this.subscriptionManager.subscribe(experimentKey, cb)
  }

  // Сбрасывает текущего пользователя: очищает данные из storage и памяти.
  // После вызова необходимо заново вызвать initializeUser.
  resetUser(): void {
    this.ensureNotDestroyed()

    this.storage.remove(USER_STORAGE_KEY)
    this.storage.remove(VARIANTS_STORAGE_KEY)
    this.userManager.reset()
    this.subscriptionManager.notifyAll(null)
  }

  destroy(): void {
    if (this.destroyed) return

    this.destroyed = true
    this.unsubscribeFromRealtime?.()
    this.unsubscribeFromRealtime = null

    if (typeof window !== "undefined" && this.storageListener) {
      window.removeEventListener("storage", this.storageListener)
      this.storageListener = null
    }

    try {
      this.realtime.disconnect()
    } catch (err) {
      this.logger?.error("[ABClient] Error during disconnect", { error: err })
    }
  }

  // ---------------------------------------------------------------------------
  // Приватные методы
  // ---------------------------------------------------------------------------

  private recalcAndNotifyVariants(): void {
    const user = this.userManager.getUser()
    if (!user) {
      return
    }

    // Пересчитываем варианты (splitPercentage берётся из конфига каждого эксперимента)
    this.experimentManager.recalcVariants(user)

    // Уведомляем подписчиков
    this.notifyAllSubscribers()
  }

  private notifyAllSubscribers(): void {
    const variants = this.storage.get<Record<string, string | null>>(VARIANTS_STORAGE_KEY) || {}

    // Итерируем по подписчикам, а не по storage.
    // Если эксперимент удалён из конфига — подписчик получит null.
    for (const key of this.subscriptionManager.getSubscribedKeys()) {
      this.subscriptionManager.notify(key, variants[key] ?? null)
    }
  }

  // Обработчик storage event: синхронизация состояния из другой вкладки.
  // Вызывается только при изменении localStorage в другой вкладке.
  private handleStorageEvent(e: StorageEvent): void {
    if (this.destroyed) return
    if (e.key !== USER_STORAGE_KEY && e.key !== VARIANTS_STORAGE_KEY) return

    if (e.key === USER_STORAGE_KEY) {
      if (e.newValue === null) {
        this.userManager.reset()
        this.subscriptionManager.notifyAll(null)
        return
      }
      try {
        const user = JSON.parse(e.newValue) as UserData
        this.userManager.setUserFromSync(user)
      } catch {
        return
      }
    }

    this.notifyAllSubscribers()
  }
}
