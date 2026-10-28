import { getBusinessConfig } from "@/server/business-config";
import type { EvaluationConfig } from "@/config/business-config";
import type { BusinessConfigContext } from "@/config/business-config";

export async function getEvaluationRuntimeConfig(
  context: BusinessConfigContext = {}
): Promise<EvaluationConfig> {
  return getBusinessConfig<EvaluationConfig>("evaluation", context);
}

export function gradeForScore(
  score: number | null,
  config: Pick<EvaluationConfig, "grades">
): { code: string; label: string } | null {
  if (score === null || !Number.isFinite(score)) return null;
  for (const grade of config.grades) {
    const aboveMin = grade.minScore === null || score >= grade.minScore;
    const belowMax = grade.maxScore === null || score <= grade.maxScore;
    if (aboveMin && belowMax) return { code: grade.code, label: grade.label };
  }
  return null;
}
