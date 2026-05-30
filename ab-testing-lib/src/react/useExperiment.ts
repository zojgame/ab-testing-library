import { useState, useEffect } from "react"
import { useABClient } from "./ABProvider"

export function useExperiment(experimentKey: string): string | null {
  const ab = useABClient()
  const [variant, setVariant] = useState<string | null>(() => {
    if (!ab.isUserInitialized()) return null

    try {
      return ab.getVariant(experimentKey)
    } catch (err) {
      // Логируем, но не крашим React-дерево.
      // Вероятная причина: невалидный ключ или destroyed client.
      console.error("[ABClient] useExperiment initial getVariant failed:", err)
      return null
    }
  })

  useEffect(() => {
    try {
      return ab.subscribe(experimentKey, setVariant)
    } catch (err) {
      // subscribe() может бросить на невалидном ключе или destroyed client.
      console.error("[ABClient] useExperiment subscribe failed:", err)
      return undefined
    }
  }, [ab, experimentKey])

  return variant
}
