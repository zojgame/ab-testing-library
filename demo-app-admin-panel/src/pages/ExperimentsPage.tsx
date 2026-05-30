import { useState } from "react"
import type { Experiment, FeatureFlag } from "../types"
import { isExperiment, isFeatureFlag } from "../types"
import { useExperimentsWebSocket } from "../hooks/useExperimentsWebSocket"
import "./ExperimentsPage.css"

export function ExperimentsPage() {
  const { config, setConfig, sendConfig, connected } = useExperimentsWebSocket()
  const experiments = config.filter(isExperiment)
  const featureFlags = config.filter(isFeatureFlag)

  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [draft, setDraft] = useState<Experiment | null>(null)
  const [newExperiment, setNewExperiment] = useState<Experiment | null>(null)

  const [editingFlagKey, setEditingFlagKey] = useState<string | null>(null)
  const [flagDraft, setFlagDraft] = useState<FeatureFlag | null>(null)
  const [newFlag, setNewFlag] = useState<FeatureFlag | null>(null)

  const startEdit = (exp: Experiment) => {
    setEditingKey(exp.key)
    setDraft({ ...exp })
    setNewExperiment(null)
    setEditingFlagKey(null)
    setFlagDraft(null)
    setNewFlag(null)
  }

  const startAdd = () => {
    setNewExperiment({
      key: "",
      variants: ["A", "B"],
      weights: [50, 50],
      status: "active",
    })
    setEditingKey(null)
    setDraft(null)
    setNewFlag(null)
    setEditingFlagKey(null)
    setFlagDraft(null)
  }

  const cancelEdit = () => {
    setEditingKey(null)
    setDraft(null)
    setNewExperiment(null)
  }

  const saveEdit = () => {
    if (draft && draft.key.trim()) {
      const updated: Experiment = {
        ...draft,
        key: draft.key.trim(),
        variants: draft.variants.map((v) => v.trim()).filter(Boolean),
        weights:
          draft.weights &&
          draft.weights.length === draft.variants.length &&
          draft.weights.every((w) => !Number.isNaN(Number(w)))
            ? draft.weights.map(Number)
            : undefined,
      }
      const next = config.filter((e) => !(isExperiment(e) && e.key === editingKey)).concat(updated)
      setConfig(next)
      sendConfig(next)
    }
    cancelEdit()
  }

  const saveNew = () => {
    if (newExperiment && newExperiment.key.trim()) {
      const key = newExperiment.key.trim()
      if (config.some((e) => e.key === key)) return
      const exp: Experiment = {
        key,
        variants: newExperiment.variants.map((v) => v.trim()).filter(Boolean),
        weights:
          newExperiment.weights &&
          newExperiment.weights.length === newExperiment.variants.length
            ? newExperiment.weights.map(Number)
            : undefined,
        status: newExperiment.status === "disabled" ? "disabled" : "active",
        splitPercentage: newExperiment.splitPercentage,
      }
      const next = [...config, exp]
      setConfig(next)
      sendConfig(next)
    }
    cancelEdit()
  }

  const remove = (key: string) => {
    const next = config.filter((e) => e.key !== key)
    setConfig(next)
    sendConfig(next)
    if (editingKey === key) cancelEdit()
    if (editingFlagKey === key) cancelFlagEdit()
  }

  const updateDraft = (updates: Partial<Experiment>) => {
    if (draft) setDraft({ ...draft, ...updates })
  }

  const updateNew = (updates: Partial<Experiment>) => {
    if (newExperiment) setNewExperiment({ ...newExperiment, ...updates })
  }

  // Feature flags
  const startFlagEdit = (flag: FeatureFlag) => {
    setEditingFlagKey(flag.key)
    setFlagDraft({ ...flag })
    setNewFlag(null)
    setEditingKey(null)
    setDraft(null)
    setNewExperiment(null)
  }

  const startAddFlag = () => {
    setNewFlag({
      type: "feature_flag",
      key: "",
      rolloutPercentage: 50,
      status: "active",
    })
    setEditingFlagKey(null)
    setFlagDraft(null)
    setNewExperiment(null)
    setEditingKey(null)
    setDraft(null)
  }

  const cancelFlagEdit = () => {
    setEditingFlagKey(null)
    setFlagDraft(null)
    setNewFlag(null)
  }

  const saveFlagEdit = () => {
    if (flagDraft && flagDraft.key.trim()) {
      const updated: FeatureFlag = {
        ...flagDraft,
        key: flagDraft.key.trim(),
        rolloutPercentage:
          flagDraft.rolloutPercentage != null
            ? Math.min(100, Math.max(0, Number(flagDraft.rolloutPercentage)))
            : 100,
      }
      const next = config
        .filter((e) => !(isFeatureFlag(e) && e.key === editingFlagKey))
        .concat(updated)
      setConfig(next)
      sendConfig(next)
    }
    cancelFlagEdit()
  }

  const saveNewFlag = () => {
    if (newFlag && newFlag.key.trim()) {
      const key = newFlag.key.trim()
      if (config.some((e) => e.key === key)) return
      const flag: FeatureFlag = {
        type: "feature_flag",
        key,
        rolloutPercentage:
          newFlag.rolloutPercentage != null
            ? Math.min(100, Math.max(0, Number(newFlag.rolloutPercentage)))
            : 100,
        status: newFlag.status === "disabled" ? "disabled" : "active",
      }
      const next = [...config, flag]
      setConfig(next)
      sendConfig(next)
    }
    cancelFlagEdit()
  }

  const updateFlagDraft = (updates: Partial<FeatureFlag>) => {
    if (flagDraft) setFlagDraft({ ...flagDraft, ...updates })
  }

  const updateNewFlag = (updates: Partial<FeatureFlag>) => {
    if (newFlag) setNewFlag({ ...newFlag, ...updates })
  }

  return (
    <div className="experiments-page">
      <header className="page-header">
        <h1 className="page-title">Эксперименты A/B</h1>
        <div className="header-meta">
          <span
            className={`status-dot ${connected ? "status-dot--connected" : ""}`}
            title={connected ? "WebSocket подключён" : "Нет соединения"}
          />
          <span className="status-text">
            {connected ? "ws://localhost:3001" : "Отключено"}
          </span>
        </div>
      </header>
      <p className="page-description">
        Изменения сохраняются на сервере и по WebSocket рассылаются всем
        клиентам (в том числе демо-приложению).
      </p>

      <div className="experiments-toolbar">
        <button
          type="button"
          className="btn btn-primary"
          onClick={startAdd}
          disabled={!connected || newExperiment !== null}
        >
          + Добавить эксперимент
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={startAddFlag}
          disabled={!connected || newFlag !== null}
        >
          + Добавить feature flag
        </button>
      </div>

      {/* Форма нового эксперимента */}
      {newExperiment && (
        <div className="experiment-card experiment-card--edit">
          <h3 className="card-title">Новый эксперимент</h3>
          <ExperimentForm
            exp={newExperiment}
            onChange={updateNew}
            onSave={saveNew}
            onCancel={cancelEdit}
            saveLabel="Создать"
          />
        </div>
      )}

      {/* Список экспериментов */}
      <ul className="experiments-list">
        {experiments
          .filter((e): e is Experiment => Array.isArray((e as Experiment).variants))
          .map((exp) => (
          <li key={exp.key} className="experiment-card">
            {editingKey === exp.key && draft ? (
              <>
                <h3 className="card-title">Редактирование</h3>
                <ExperimentForm
                  exp={draft}
                  onChange={updateDraft}
                  onSave={saveEdit}
                  onCancel={cancelEdit}
                  saveLabel="Сохранить"
                />
              </>
            ) : (
              <>
                <div className="experiment-row">
                  <div className="experiment-main">
                    <span className="experiment-key">{exp.key}</span>
                    <span
                      className={`experiment-status experiment-status--${exp.status ?? "active"}`}
                    >
                      {exp.status === "disabled" ? "выкл" : "вкл"}
                    </span>
                  </div>
                  <div className="experiment-variants">
                    {exp.variants.join(" · ")}
                    {exp.weights?.length
                      ? ` (${exp.weights.join(", ")})`
                      : ""}
                    {exp.splitPercentage !== undefined && (
                      <span className="experiment-split">
                        {" "}— трафик: {exp.splitPercentage}%
                      </span>
                    )}
                  </div>
                  <div className="experiment-actions">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => startEdit(exp)}
                      disabled={!connected}
                    >
                      Изменить
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-danger"
                      onClick={() => remove(exp.key)}
                      disabled={!connected}
                    >
                      Удалить
                    </button>
                  </div>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>

      {experiments.length === 0 && !newExperiment && connected && (
        <p className="empty-state">Нет экспериментов. Добавьте первый.</p>
      )}

      {/* Feature flags */}
      <h2 className="section-title">Feature flags</h2>

      {newFlag && (
        <div className="experiment-card experiment-card--edit experiment-card--flag">
          <h3 className="card-title">Новый feature flag</h3>
          <FeatureFlagForm
            flag={newFlag}
            onChange={updateNewFlag}
            onSave={saveNewFlag}
            onCancel={cancelFlagEdit}
            saveLabel="Создать"
          />
        </div>
      )}

      <ul className="experiments-list">
        {featureFlags.map((flag) => (
          <li key={flag.key} className="experiment-card experiment-card--flag">
            {editingFlagKey === flag.key && flagDraft ? (
              <>
                <h3 className="card-title">Редактирование</h3>
                <FeatureFlagForm
                  flag={flagDraft}
                  onChange={updateFlagDraft}
                  onSave={saveFlagEdit}
                  onCancel={cancelFlagEdit}
                  saveLabel="Сохранить"
                />
              </>
            ) : (
              <>
                <div className="experiment-row">
                  <div className="experiment-main">
                    <span className="experiment-key experiment-key--flag">
                      {flag.key}
                    </span>
                    <span
                      className={`experiment-status experiment-status--${flag.status ?? "active"}`}
                    >
                      {flag.status === "disabled" ? "выкл" : "вкл"}
                    </span>
                  </div>
                  <div className="experiment-variants">
                    rollout: {flag.rolloutPercentage ?? 100}%
                  </div>
                  <div className="experiment-actions">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => startFlagEdit(flag)}
                      disabled={!connected}
                    >
                      Изменить
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-danger"
                      onClick={() => remove(flag.key)}
                      disabled={!connected}
                    >
                      Удалить
                    </button>
                  </div>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>

      {featureFlags.length === 0 && !newFlag && connected && (
        <p className="empty-state">Нет feature flags. Добавьте первый.</p>
      )}
    </div>
  )
}

function FeatureFlagForm({
  flag,
  onChange,
  onSave,
  onCancel,
  saveLabel,
}: {
  flag: FeatureFlag
  onChange: (updates: Partial<FeatureFlag>) => void
  onSave: () => void
  onCancel: () => void
  saveLabel: string
}) {
  return (
    <div className="form-fields">
      <label className="field">
        <span>Ключ (key)</span>
        <input
          type="text"
          value={flag.key}
          onChange={(e) => onChange({ key: e.target.value })}
          placeholder="например beta_ui"
          className="field-input"
        />
      </label>
      <label className="field">
        <span>Rollout, % (0–100)</span>
        <input
          type="number"
          min={0}
          max={100}
          value={flag.rolloutPercentage ?? ""}
          onChange={(e) => {
            const val = e.target.value.trim()
            onChange({
              rolloutPercentage:
                val === "" ? undefined : Math.min(100, Math.max(0, Number(val))),
            })
          }}
          placeholder="50"
          className="field-input"
        />
      </label>
      <label className="field field-row">
        <span>Статус</span>
        <select
          value={flag.status ?? "active"}
          onChange={(e) =>
            onChange({
              status: e.target.value === "disabled" ? "disabled" : "active",
            })
          }
          className="field-select"
        >
          <option value="active">active</option>
          <option value="disabled">disabled</option>
        </select>
      </label>
      <div className="form-actions">
        <button type="button" className="btn btn-primary" onClick={onSave}>
          {saveLabel}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Отмена
        </button>
      </div>
    </div>
  )
}

function ExperimentForm({
  exp,
  onChange,
  onSave,
  onCancel,
  saveLabel,
}: {
  exp: Experiment
  onChange: (updates: Partial<Experiment>) => void
  onSave: () => void
  onCancel: () => void
  saveLabel: string
}) {
  const variantsStr = exp.variants.join(", ")
  const weightsStr = exp.weights?.join(", ") ?? ""

  return (
    <div className="form-fields">
      <label className="field">
        <span>Ключ (key)</span>
        <input
          type="text"
          value={exp.key}
          onChange={(e) => onChange({ key: e.target.value })}
          placeholder="например checkout-button"
          className="field-input"
        />
      </label>
      <label className="field">
        <span>Варианты (через запятую)</span>
        <input
          type="text"
          value={variantsStr}
          onChange={(e) =>
            onChange({
              variants: e.target.value.split(",").map((v) => v.trim()),
            })
          }
          placeholder="A, B"
          className="field-input"
        />
      </label>
      <label className="field">
        <span>Веса (опционально, через запятую)</span>
        <input
          type="text"
          value={weightsStr}
          onChange={(e) => {
            const raw = e.target.value.split(",").map((s) => s.trim())
            const nums = raw.map(Number)
            onChange({
              weights: raw.every((_, i) => !Number.isNaN(nums[i]))
                ? nums
                : undefined,
            })
          }}
          placeholder="50, 50"
          className="field-input"
        />
      </label>
      <label className="field">
        <span>Трафик, % (0–100, пусто = 100%)</span>
        <input
          type="number"
          min={0}
          max={100}
          value={exp.splitPercentage ?? ""}
          onChange={(e) => {
            const val = e.target.value.trim()
            onChange({
              splitPercentage: val === "" ? undefined : Math.min(100, Math.max(0, Number(val))),
            })
          }}
          placeholder="100"
          className="field-input"
        />
      </label>
      <label className="field field-row">
        <span>Статус</span>
        <select
          value={exp.status ?? "active"}
          onChange={(e) =>
            onChange({
              status: e.target.value === "disabled" ? "disabled" : "active",
            })
          }
          className="field-select"
        >
          <option value="active">active</option>
          <option value="disabled">disabled</option>
        </select>
      </label>
      <div className="form-actions">
        <button type="button" className="btn btn-primary" onClick={onSave}>
          {saveLabel}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Отмена
        </button>
      </div>
    </div>
  )
}
