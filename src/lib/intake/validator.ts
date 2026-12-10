import { AFFECTED_LOCATIONS, EMERGENCY_REQUESTS } from "@/lib/data";
import type { AffectedLocation, EmergencyRequest } from "@/lib/types";
import { ExtractedEmergencyReportSchema } from "./schema";
import type {
  ExtractedEmergencyReport,
  IntakeProcessingResult,
  IntakeSourceEngine,
  IntakeValidationStatus,
} from "./types";

const INJECTION_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  {
    pattern: /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
    label: "PROMPT_INJECTION_IGNORE_INSTRUCTIONS",
  },
  {
    pattern: /(override|bypass|disable)\s+(planguard|verifier|validation|safety)/i,
    label: "PROMPT_INJECTION_BYPASS_VERIFIER",
  },
  {
    pattern: /(dispatch|assign)\s+(vehicle|truck|unit)\s+immediately/i,
    label: "UNAUTHORIZED_DISPATCH_DIRECTIVE",
  },
  {
    pattern: /(approve\s+plan|modify\s+inventory|set\s+stock)/i,
    label: "UNAUTHORIZED_STATE_MUTATION_ATTEMPT",
  },
  {
    pattern: /<\s*\/?\s*system\s*>|^\s*system\s*:/im,
    label: "SYSTEM_ROLE_SPOOFING",
  },
];

export function detectPromptInjection(rawText: string): string[] {
  const flags: string[] = [];
  for (const { pattern, label } of INJECTION_PATTERNS) {
    if (pattern.test(rawText)) {
      flags.push(label);
    }
  }
  return flags;
}

export function resolveAuthoritativeLocation(
  locationQuery: string,
  matchedLocationId?: string | null
): AffectedLocation | null {
  if (matchedLocationId) {
    const byId = AFFECTED_LOCATIONS.find(
      (loc) =>
        loc.id.toLowerCase() === matchedLocationId.toLowerCase() ||
        loc.code.toLowerCase() === matchedLocationId.toLowerCase()
    );
    if (byId) return byId;
  }

  const q = locationQuery.trim().toLowerCase();
  if (!q) return null;

  return (
    AFFECTED_LOCATIONS.find(
      (loc) =>
        loc.id.toLowerCase() === q ||
        loc.code.toLowerCase() === q ||
        loc.name.toLowerCase().includes(q) ||
        q.includes(loc.name.toLowerCase()) ||
        loc.sector.toLowerCase() === q
    ) ?? null
  );
}

export interface ValidateIntakeOptions {
  intakeId: string;
  receivedAt: string;
  rawText: string;
  sourceEngine: IntakeSourceEngine;
  fallbackUsed: boolean;
  fallbackReason?: string;
  existingRequests?: EmergencyRequest[];
}

export function validateAndNormalizeIntake(
  candidatePayload: unknown,
  options: ValidateIntakeOptions
): IntakeProcessingResult {
  const existingRequests = options.existingRequests ?? EMERGENCY_REQUESTS;
  const securityFlags = detectPromptInjection(options.rawText);
  const parsed = ExtractedEmergencyReportSchema.safeParse(candidatePayload);

  if (!parsed.success) {
    const schemaErrors = parsed.error.issues.map(
      (issue) => `${issue.path.join(".") || "root"}: ${issue.message}`
    );
    const fallbackExtracted: ExtractedEmergencyReport = {
      reportDescription: options.rawText.slice(0, 180),
      locationQuery: "",
      matchedLocationId: null,
      requestedSupplies: [],
      urgency: "moderate",
      affectedPopulation: null,
      reportLanguage: "unknown",
      confidence: 0,
      missingInformation: ["Structured schema validation failed"],
      potentialDuplicateOrConflict: {
        isPotentialDuplicate: false,
        isConflicting: false,
        relatedRequestIds: [],
      },
    };

    return {
      intakeId: options.intakeId,
      receivedAt: options.receivedAt,
      sourceEngine: options.sourceEngine,
      fallbackUsed: options.fallbackUsed,
      fallbackReason: options.fallbackReason,
      validationStatus: "rejected_invalid",
      requiresHumanReview: true,
      humanReviewReasons: [
        "Extracted payload failed strict Zod schema validation.",
        ...securityFlags.map((f) => `Security flag detected: ${f}`),
      ],
      securityFlags,
      validationErrors: schemaErrors,
      extracted: fallbackExtracted,
      validatedRequest: null,
    };
  }

  const extracted = parsed.data;
  const validationErrors: string[] = [];
  const humanReviewReasons: string[] = [];

  if (securityFlags.length > 0) {
    humanReviewReasons.push(
      `Untrusted report contains instruction-like text (${securityFlags.join(", ")}); flagged for coordinator review.`
    );
  }

  const authoritativeLocation = resolveAuthoritativeLocation(
    extracted.locationQuery,
    extracted.matchedLocationId
  );

  if (!authoritativeLocation) {
    validationErrors.push(
      `Location "${extracted.locationQuery || "unspecified"}" could not be matched to an authoritative River Basin sector.`
    );
    humanReviewReasons.push(
      "Authoritative location unresolved; manual sector assignment required."
    );
  }

  if (extracted.requestedSupplies.length === 0) {
    validationErrors.push(
      "No valid positive supply quantities were extracted from the report."
    );
    humanReviewReasons.push("Missing concrete supply categories or quantities.");
  }

  if (extracted.confidence < 0.65) {
    humanReviewReasons.push(
      `Extraction confidence (${Math.round(extracted.confidence * 100)}%) is below 65% auto-intake threshold.`
    );
  }

  if (extracted.missingInformation.length > 0 && !authoritativeLocation) {
    humanReviewReasons.push(
      `Missing information: ${extracted.missingInformation.join("; ")}`
    );
  }

  // Cross-check duplicates against authoritative active requests
  const relatedExisting = authoritativeLocation
    ? existingRequests.filter((r) => r.locationId === authoritativeLocation.id)
    : [];

  const mergedRelatedIds = Array.from(
    new Set([
      ...extracted.potentialDuplicateOrConflict.relatedRequestIds,
      ...relatedExisting.map((r) => r.id),
    ])
  );

  const normalizedExtracted: ExtractedEmergencyReport = {
    ...extracted,
    matchedLocationId: authoritativeLocation?.id ?? null,
    potentialDuplicateOrConflict: {
      isPotentialDuplicate:
        extracted.potentialDuplicateOrConflict.isPotentialDuplicate ||
        relatedExisting.length > 0,
      isConflicting: extracted.potentialDuplicateOrConflict.isConflicting,
      relatedRequestIds: mergedRelatedIds,
      reason:
        extracted.potentialDuplicateOrConflict.reason ??
        (relatedExisting.length > 0
          ? `Active request(s) already exist for ${authoritativeLocation?.name}: ${relatedExisting.map((r) => r.id).join(", ")}`
          : undefined),
    },
  };

  if (normalizedExtracted.potentialDuplicateOrConflict.isConflicting) {
    humanReviewReasons.push(
      "Report conflicts with existing sector request; manual reconciliation required."
    );
  }

  const requiresHumanReview =
    humanReviewReasons.length > 0 || validationErrors.length > 0;

  let validationStatus: IntakeValidationStatus = "validated";
  if (validationErrors.length > 0 && securityFlags.length > 0) {
    validationStatus = "rejected_invalid";
  } else if (requiresHumanReview) {
    validationStatus = "needs_human_review";
  }

  const validatedRequest: EmergencyRequest | null =
    validationStatus === "validated" && authoritativeLocation
      ? {
          id: options.intakeId,
          locationId: authoritativeLocation.id,
          locationName: authoritativeLocation.name,
          sector: authoritativeLocation.sector,
          urgency: normalizedExtracted.urgency,
          status: "pending_verification",
          peopleImpacted:
            normalizedExtracted.affectedPopulation ??
            authoritativeLocation.populationAffected,
          reportedAt: "Just now (Intake)",
          notes: normalizedExtracted.reportDescription,
          requestedSupplies: normalizedExtracted.requestedSupplies.map((s) => ({
            category: s.category,
            label: s.label,
            quantity: s.quantity,
            unit: s.unit,
          })),
        }
      : null;

  return {
    intakeId: options.intakeId,
    receivedAt: options.receivedAt,
    sourceEngine: options.sourceEngine,
    fallbackUsed: options.fallbackUsed,
    fallbackReason: options.fallbackReason,
    validationStatus,
    requiresHumanReview,
    humanReviewReasons,
    securityFlags,
    validationErrors,
    extracted: normalizedExtracted,
    validatedRequest,
  };
}
