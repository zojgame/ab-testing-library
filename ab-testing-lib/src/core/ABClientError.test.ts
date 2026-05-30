import { it, expect, describe } from "vitest"
import { ABClientError } from "./ABClientError"

describe("ABClientError", () => {
  it("should be an instance of Error", () => {
    const error = new ABClientError("INVALID_CONFIG", "test message")
    expect(error).toBeInstanceOf(Error)
  })

  it("should be an instance of ABClientError", () => {
    const error = new ABClientError("INVALID_CONFIG", "test message")
    expect(error).toBeInstanceOf(ABClientError)
  })

  it("should store the error code", () => {
    const error = new ABClientError("USER_NOT_INITIALIZED", "user missing")
    expect(error.code).toBe("USER_NOT_INITIALIZED")
  })

  it("should store the message", () => {
    const error = new ABClientError("CLIENT_DESTROYED", "client is gone")
    expect(error.message).toBe("client is gone")
  })

  it("should set name to 'ABClientError'", () => {
    const error = new ABClientError("INVALID_CONFIG", "bad config")
    expect(error.name).toBe("ABClientError")
  })

  it("should work with all error codes", () => {
    const codes = [
      "USER_NOT_INITIALIZED",
      "CLIENT_DESTROYED",
      "INVALID_CONFIG",
      "INVALID_EXPERIMENT_KEY",
      "MISSING_PROVIDER",
    ] as const

    for (const code of codes) {
      const error = new ABClientError(code, `error: ${code}`)
      expect(error.code).toBe(code)
      expect(error.message).toBe(`error: ${code}`)
      expect(error).toBeInstanceOf(ABClientError)
      expect(error).toBeInstanceOf(Error)
    }
  })

  it("should have a stack trace", () => {
    const error = new ABClientError("INVALID_CONFIG", "trace test")
    expect(error.stack).toBeDefined()
    expect(error.stack).toContain("trace test")
  })

  it("should be catchable as Error in try/catch", () => {
    let caught: Error | null = null

    try {
      throw new ABClientError("MISSING_PROVIDER", "no provider")
    } catch (e) {
      caught = e as Error
    }

    expect(caught).toBeInstanceOf(ABClientError)
    expect((caught as ABClientError).code).toBe("MISSING_PROVIDER")
  })
})
