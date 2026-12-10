export type {
  DuplicateConflictIndicator,
  ExtractedEmergencyReport,
  ExtractedSupplyItem,
  IntakeProcessingResult,
  IntakeSourceEngine,
  IntakeValidationStatus,
  RawIntakeMessage,
} from "./types";

export {
  DuplicateConflictSchema,
  ExtractedEmergencyReportSchema,
  ExtractedSupplyItemSchema,
  RawIntakeSubmissionSchema,
  SupplyCategorySchema,
  UrgencyLevelSchema,
} from "./schema";

export { parseEmergencyReportDeterministically } from "./deterministicParser";
export {
  detectPromptInjection,
  resolveAuthoritativeLocation,
  validateAndNormalizeIntake,
} from "./validator";

export const INTAKE_MODULE_STATUS = "ACTIVE_GEMINI_WITH_FALLBACK" as const;
