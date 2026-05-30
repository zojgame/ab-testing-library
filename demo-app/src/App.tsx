import {
  ABProvider,
  LocalStorageAdapter,
  WebSocketProvider,
} from "ab-testing-lib/react"
import type { ABClientConfig } from "ab-testing-lib/react"
import { ExperimentsDemo}  from "./components/ExperimentsDemo"

// Важно: backend-демо поднимает WebSocket-сервер на ws://localhost:3001
// см. demo-app-backend/server.js
const abConfig: ABClientConfig = {
  storage: new LocalStorageAdapter(),
  realtime: new WebSocketProvider("ws://localhost:3001"),
}



export default function App() {
  return (
    <ABProvider config={abConfig}>
      <ExperimentsDemo />
    </ABProvider>
  )
}
