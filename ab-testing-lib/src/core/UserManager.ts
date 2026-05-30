import { UserData, InitializeUserOptions } from "./types"

// Генерирует уникальный ID пользователя.
// Используется когда id не передан явно при инициализации.
// ID генерируется один раз и сохраняется в storage (ABClient),
// что обеспечивает детерминированность: один и тот же пользователь
// всегда получает один и тот же сгенерированный ID.
function generateUserId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }

  // Fallback для окружений без crypto.randomUUID
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === "x" ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export class UserManager {
  private user: UserData | null = null
  private options: InitializeUserOptions = {}

  // Инициализирует пользователя.
  // Если id не передан, генерирует уникальный ID автоматически.
  // Сохраняет пользователя в памяти для последующего детерминированного назначения вариантов.
  initializeUser(data: UserData, options?: InitializeUserOptions): void {
    this.user = {
      id: data.id || generateUserId(),
      email: data.email,
      attributes: data.attributes ? { ...data.attributes } : {},
    }

    if (options) {
      this.options = { ...options }
    }
  }

  // Обновляет данные пользователя (merge).
  // Для пересчёта вариантов при изменении атрибутов вызывающий код
  // (ABClient) должен вызвать recalcVariants с опцией reassignVariant.
  updateUser(data: Partial<UserData>): void {
    if (!this.user) return

    this.user = {
      ...this.user,
      ...(data.id !== undefined && { id: data.id }),
      ...(data.email !== undefined && { email: data.email }),
      attributes: {
        ...this.user.attributes,
        ...(data.attributes ?? {}),
      },
    }
  }

  // Сбрасывает пользователя — очищает данные из памяти.
  reset(): void {
    this.user = null
    this.options = {}
  }

  // Восстанавливает пользователя из синхронизации с другой вкладкой.
  // Не пишет в storage и не генерирует id — только обновляет память.
  setUserFromSync(data: UserData | null): void {
    if (data === null) {
      this.reset()
      return
    }

    this.user = {
      id: data.id ?? "anonymous",
      email: data.email,
      attributes: data.attributes ? { ...data.attributes } : {},
    }
  }

  // Возвращает текущего пользователя или null.
  // Возвращается копия, чтобы избежать мутации внутреннего состояния.
  getUser(): UserData | null {
    if (!this.user) return null

    return {
      id: this.user.id,
      email: this.user.email,
      attributes: this.user.attributes ? { ...this.user.attributes } : undefined,
    }
  }
}
