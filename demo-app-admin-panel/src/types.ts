export type Experiment = {
  key: string
  variants: string[]
  weights?: number[]
  status?: "active" | "disabled"
  /** Процент трафика (0–100), участвующего в эксперименте */
  splitPercentage?: number
}

export type FeatureFlag = {
  type: "feature_flag"
  key: string
  status?: "active" | "disabled"
  /** Процент пользователей (0–100), для которых флаг включён */
  rolloutPercentage?: number
}

export type ConfigItem = Experiment | FeatureFlag

export function isFeatureFlag(item: ConfigItem): item is FeatureFlag {
  return (item as FeatureFlag).type === "feature_flag"
}

export function isExperiment(item: ConfigItem): item is Experiment {
  return Array.isArray((item as Experiment).variants)
}
