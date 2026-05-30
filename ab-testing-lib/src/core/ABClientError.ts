// Коды ошибок ABClient.
// Позволяют программно обрабатывать конкретные ситуации:
//   catch (e) {
//     if (e instanceof ABClientError && e.code === 'USER_NOT_INITIALIZED') { ... }
//   }
export type ABClientErrorCode =
  | "USER_NOT_INITIALIZED"
  | "CLIENT_DESTROYED"
  | "INVALID_CONFIG"
  | "INVALID_EXPERIMENT_KEY"
  | "MISSING_PROVIDER"

// Ошибка, выбрасываемая библиотекой AB-тестирования
// при неправильном использовании API.
export class ABClientError extends Error {
  public readonly code: ABClientErrorCode

  constructor(code: ABClientErrorCode, message: string) {
    super(message)
    this.name = "ABClientError"
    this.code = code

    // Корректный прототип для instanceof в TypeScript
    Object.setPrototypeOf(this, ABClientError.prototype)
  }
}
