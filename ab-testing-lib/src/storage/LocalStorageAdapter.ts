import { StorageAdapter } from "./StorageAdapter"

function getStorage(): Storage | null {
  if (typeof window === "undefined") {
    console.error("localStorage недоступен: среда выполнения без window")
    return null
  }

  try {
    return window.localStorage
  } catch (err) {
    console.error("Не удалось получить localStorage:", err)
    return null
  }
}

export class LocalStorageAdapter implements StorageAdapter {
  get<T>(key: string): T | null {
    const storage = getStorage()
    if (!storage) return null

    try {
      const raw = storage.getItem(key)
      if (raw === null) return null
      return JSON.parse(raw) as T
    } catch (err) {
      console.error("Ошибка чтения данных из localStorage по ключу", key, err)
      return null
    }
  }

  set<T>(key: string, value: T): void {
    const storage = getStorage()
    if (!storage) return

    try {
      storage.setItem(key, JSON.stringify(value))
    } catch (err) {
      console.error("Ошибка записи данных в localStorage по ключу", key, err)
    }
  }

  remove(key: string): void {
    const storage = getStorage()
    if (!storage) return

    try {
      storage.removeItem(key)
    } catch (err) {
      console.error("Ошибка удаления данных из localStorage по ключу", key, err)
    }
  }
}
