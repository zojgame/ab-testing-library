import { createContext, useContext, useEffect, useRef, useMemo, type ReactNode } from "react"
import { ABClient } from "../core/ABClient"
import { ABClientError } from "../core/ABClientError"
import type { ABClientConfig } from "../core/types"

const ABContext = createContext<ABClient | null>(null)

interface ABProviderProps {
  config: ABClientConfig
  children: ReactNode
}

export function ABProvider({ config, children }: ABProviderProps): ReactNode {
  const client = useMemo(() => new ABClient(config), [config])
  const prevClientRef = useRef<ABClient | null>(null)

  useEffect(() => {
    prevClientRef.current = client
    return () => {
      client.destroy()
    }
  }, [client])

  return <ABContext.Provider value={client}>{children}</ABContext.Provider>
}

export function useABClient(): ABClient {
  const client = useContext(ABContext)

  if (!client) {
    throw new ABClientError(
      "MISSING_PROVIDER",
      "useABClient() must be used within <ABProvider>. " +
        "Wrap your component tree with <ABProvider config={...}>.",
    )
  }

  return client
}
