import { useState, useCallback, useEffect } from "react"
import { useABClient, useExperiment, useFeatureFlag } from "ab-testing-lib/react"
import "./ExperimentsDemo.css"

function UserDataBlock({ user }: { user: { id?: string; email?: string; attributes?: Record<string, unknown> } | null }) {
  if (!user) return <p className="user-hint">Пользователь не инициализирован</p>
  return (
    <ul className="data-list">
      <li>
        <span className="data-key">id</span>
        <span className="data-value data-value--mono">{user.id ?? "—"}</span>
      </li>
      {user.email != null && (
        <li>
          <span className="data-key">email</span>
          <span className="data-value">{user.email || "—"}</span>
        </li>
      )}
      {user.attributes && Object.keys(user.attributes).length > 0 && (
        <li>
          <span className="data-key">attributes</span>
          <span className="data-value data-value--mono">
            {JSON.stringify(user.attributes)}
          </span>
        </li>
      )}
    </ul>
  )
}

function generateRandomEmail(): string {
  const names = ["alex", "maria", "ivan", "olga", "dmitry", "anna", "sergey", "elena", "pavel", "kate"]
  const domains = ["mail.com", "example.com", "test.io", "demo.org"]
  const name = names[Math.floor(Math.random() * names.length)]
  const num = Math.floor(Math.random() * 999) + 1
  const domain = domains[Math.floor(Math.random() * domains.length)]
  return `${name}${num}@${domain}`
}

export const ExperimentsDemo = () => {
  const ab = useABClient()
  const [isUserInitialized, setIsUserInitialized] = useState(() => ab.isUserInitialized())
  const [email, setEmail] = useState("")

  const checkoutVariant = useExperiment("checkout-button")
  const pricingVariant = useExperiment("pricing-tiers")
  const betaUiEnabled = useFeatureFlag("beta_ui")
  const newDashboardEnabled = useFeatureFlag("new_dashboard")

  // Синхронизация с инициализацией из другой вкладки: при cross-tab sync подписчики
  // получают новые варианты и компонент ре-рендерится — подтягиваем флаг экрана
  useEffect(() => {
    if (ab.isUserInitialized()) {
      setIsUserInitialized(true)
    }
  }, [ab, checkoutVariant, pricingVariant])

  const handleStart = useCallback(() => {
    ab.initializeUser({
      email: email || undefined,
      attributes: { country: "KZ" },
    })
    setIsUserInitialized(true)
  }, [ab, email])

  const changeUser = () => {
    const randomEmail = generateRandomEmail()
    // Сбрасываем текущего пользователя и инициализируем нового
    ab.resetUser()
    ab.initializeUser({ email: randomEmail, attributes: { country: "KZ" } })
    setEmail(randomEmail)
  }

  const checkoutLabel =
    checkoutVariant === "B" ? "Купить сейчас" : "Добавить в корзину"

  if (!isUserInitialized) {
    return (
      <div className="experiments-root">
        <div className="welcome-container">
          <div className="welcome-icon">⚡</div>
          <h1 className="welcome-title">AB Testing Library Demo</h1>
          <p className="welcome-description">
            Наглядная демонстрация назначения вариантов, работы с пользователем
            и обновления конфигурации экспериментов в реальном времени.
          </p>
          <input
            type="email"
            className="welcome-email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <button type="button" className="welcome-button" onClick={handleStart}>
            Начать
          </button>
          <p className="welcome-hint">
            Нажмите кнопку, чтобы инициализировать пользователя и запустить эксперименты
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="experiments-root">
      <div className="experiments-container">
        <header className="experiments-header">
          <h1 className="experiments-title">
            AB Testing Library Demo
          </h1>
          <p className="experiments-subtitle">
            Наглядная демонстрация назначения вариантов, работы с пользователем
            и обновления конфигурации экспериментов в реальном времени.
          </p>
        </header>

        <div className="experiments-grid">
          {/* Левая колонка: "продуктовый" экран */}
          <section className="experiments-left">
            <div
              className={[
                "pricing-banner",
                pricingVariant === "highlighted" && "pricing-banner--highlighted",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <span>
                {pricingVariant === "highlighted"
                  ? "Тарифы подсвечены для части аудитории"
                  : "Тарифы отображаются в обычном режиме"}
              </span>
              <span
                className={[
                  "pricing-badge",
                  pricingVariant === "highlighted" && "pricing-badge--highlighted",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                pricing-tiers: {pricingVariant ?? "null"}
              </span>
            </div>

            <div className="product-card">
              <div className="product-icon">
                ✦
              </div>

              <div className="product-main">
                <div className="product-header">
                  <div>
                    <h2 className="product-title">
                      Карточка товара
                    </h2>
                    <p className="product-description">
                      Кнопка и подсветка тарифов управляются экспериментами.
                    </p>
                  </div>

                  <span className="variant-badge">
                    checkout-button: {checkoutVariant ?? "null"}
                  </span>
                </div>

                <button
                  type="button"
                  className={[
                    "checkout-button",
                    checkoutVariant === "B"
                      ? "checkout-button--b"
                      : "checkout-button--a",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {checkoutLabel}
                </button>
              </div>
            </div>
          </section>

          {/* Правая колонка: данные пользователя */}
          <section className="experiments-right">
            <div className="user-panel">
              <h3 className="panel-title">Пользователь</h3>

              {/* 1) Юзер + атрибуты */}
              <div className="user-block">
                <h4 className="block-title">Данные пользователя</h4>
                <UserDataBlock user={ab.getUser()} />
                <div className="user-actions">
                  <button
                    type="button"
                    onClick={changeUser}
                    className="btn btn-outline"
                  >
                    Сменить пользователя + пересчитать варианты
                  </button>
                </div>
              </div>

              {/* 2) Эксперименты */}
              <div className="user-block">
                <h4 className="block-title">Эксперименты</h4>
                <ul className="data-list">
                  <li>
                    <span className="data-key">checkout-button</span>
                    <span className="data-value">{checkoutVariant ?? "null"}</span>
                  </li>
                  <li>
                    <span className="data-key">pricing-tiers</span>
                    <span className="data-value">{pricingVariant ?? "null"}</span>
                  </li>
                </ul>
              </div>

              {/* 3) Feature flags */}
              <div className="user-block">
                <h4 className="block-title">Feature flags</h4>
                <ul className="data-list">
                  <li>
                    <span className="data-key">beta_ui</span>
                    <span className={`data-value data-value--flag ${betaUiEnabled ? "data-value--on" : "data-value--off"}`}>
                      {betaUiEnabled ? "вкл" : "выкл"}
                    </span>
                  </li>
                  <li>
                    <span className="data-key">new_dashboard</span>
                    <span className={`data-value data-value--flag ${newDashboardEnabled ? "data-value--on" : "data-value--off"}`}>
                      {newDashboardEnabled ? "вкл" : "выкл"}
                    </span>
                  </li>
                </ul>
              </div>

              <p className="user-hint">
                Данные и варианты сохраняются в storage.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}