import type { VariantCallback } from "./types"

// Управляет подписками на изменение вариантов экспериментов.
// Уведомляет подписчиков при обновлении конфига (WebSocket), recalc и rehydration.
export class SubscriptionManager {
  private subscribers = new Map<string, Set<VariantCallback>>()

  // Подписывается на изменения варианта эксперимента.
  // Возвращает функцию отписки (для cleanup в useEffect).
  subscribe(experimentKey: string, cb: VariantCallback): () => void {
    const key = experimentKey
    if (!this.subscribers.has(key)) {
      this.subscribers.set(key, new Set())
    }
    this.subscribers.get(key)!.add(cb)

    return () => {
      this.subscribers.get(key)?.delete(cb)
    }
  }

  // Вызывает всех подписчиков эксперимента с новым вариантом.
  // Вызывается при: config update, recalcVariants, rehydration после reload.
  // Каждый callback изолирован: если один бросит ошибку,
  // остальные подписчики всё равно получат уведомление.
  notify(experimentKey: string, variant: string | null): void {
    const callbacks = this.subscribers.get(experimentKey)
    if (!callbacks) return
    callbacks.forEach((cb) => {
      try {
        cb(variant)
      } catch (err) {
        console.error(
          `[ABClient] Subscriber callback error for experiment "${experimentKey}":`,
          err,
        )
      }
    })
  }

  // Уведомляет всех подписчиков всех экспериментов одним значением.
  // Используется при resetUser() для сброса UI в null.
  notifyAll(variant: string | null): void {
    this.subscribers.forEach((callbacks, key) => {
      callbacks.forEach((cb) => {
        try {
          cb(variant)
        } catch (err) {
          console.error(`[ABClient] Subscriber callback error for experiment "${key}":`, err)
        }
      })
    })
  }

  // Возвращает ключи всех экспериментов, на которые есть активные подписчики.
  getSubscribedKeys(): string[] {
    return Array.from(this.subscribers.keys())
  }
}
