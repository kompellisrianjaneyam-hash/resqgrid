import type { EmergencyRequest, SupplyCategory, UrgencyLevel } from "@/lib/types";

export interface RawIntakeMessage {
  id: string;
  channel: "radio" | "municipal_feed" | "field_sms" | "operator_form";
  receivedAt: string;
  rawText: string;
}

export interface ExtractedSupplyItem {
  category: SupplyCategory;
  label: string;
  quantity: number;
  unit: string;
}

export interface DuplicateConflictIndicator {
  isPotentialDuplicate: boolean;
  isConflicting: boolean;
  relatedRequestIds: string[];
  reason?: string;
}

export interface ExtractedEmergencyReport {
  reportDescription: string;
  locationQuery: string;
  matchedLocationId?: string | null;
  requestedSupplies: ExtractedSupplyItem[];
  urgency: UrgencyLevel;
  affectedPopulation: number | null;
  reportLanguage: string;
  confidence: number;
  missingInformation: string[];
  potentialDuplicateOrConflict: DuplicateConflictIndicator;
}

export type IntakeValidationStatus =
  | "validated"
  | "needs_human_review"
  | "rejected_invalid";

export type IntakeSourceEngine = "gemini" | "deterministic_fallback";

export interface IntakeProcessingResult {
  intakeId: string;
  receivedAt: string;
  sourceEngine: IntakeSourceEngine;
  fallbackUsed: boolean;
  fallbackReason?: string;
  validationStatus: IntakeValidationStatus;
  requiresHumanReview: boolean;
  humanReviewReasons: string[];
  securityFlags: string[];
  validationErrors: string[];
  extracted: ExtractedEmergencyReport;
  /** Non-null only when validationStatus === "validated" */
  validatedRequest: EmergencyRequest | null;
}
