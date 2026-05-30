import { useState, useEffect } from "react"
import { useABClient } from "./ABProvider"

// Подписывается на feature flag по ключу и возвращает, включён ли флаг.
// При изменении конфига (real-time) значение обновляется.
export function useFeatureFlag(featureKey: string): boolean {
  const ab = useABClient()
  const [enabled, setEnabled] = useState<boolean>(() => {
    if (!ab.isUserInitialized()) return false
    try {
      return ab.isFeatureEnabled(featureKey)
    } catch {
      return false
    }
  })

  useEffect(() => {
    if (ab.isUserInitialized()) {
      queueMicrotask(() => {
        try {
          setEnabled(ab.isFeatureEnabled(featureKey))
        } catch {
          setEnabled(false)
        }
      })
    }
    const cb = (variant: string | null) => setEnabled(variant === "on")
    try {
      return ab.subscribe(featureKey, cb)
    } catch {
      return undefined
    }
  }, [ab, featureKey])

  return enabled
}
