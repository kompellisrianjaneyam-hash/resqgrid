import { z } from "zod";

export const SupplyCategorySchema = z.enum([
  "potable_water",
  "medical_kits",
  "emergency_rations",
  "power_comms",
  "shelter_blankets",
]);

export const UrgencyLevelSchema = z.enum(["critical", "high", "moderate"]);

export const ExtractedSupplyItemSchema = z.object({
  category: SupplyCategorySchema,
  label: z.string().trim().min(1).max(80),
  quantity: z.number().int().positive().max(10000),
  unit: z.string().trim().min(1).max(24),
});

export const DuplicateConflictSchema = z.object({
  isPotentialDuplicate: z.boolean(),
  isConflicting: z.boolean(),
  relatedRequestIds: z.array(z.string().trim().min(1).max(32)).max(10),
  reason: z.string().trim().max(240).optional(),
});

export const ExtractedEmergencyReportSchema = z.object({
  reportDescription: z.string().trim().min(3).max(500),
  locationQuery: z.string().trim().max(120),
  matchedLocationId: z.string().trim().max(40).nullable().optional(),
  requestedSupplies: z.array(ExtractedSupplyItemSchema).max(10),
  urgency: UrgencyLevelSchema,
  affectedPopulation: z.number().int().positive().max(500000).nullable(),
  reportLanguage: z.string().trim().min(2).max(24),
  confidence: z.number().min(0).max(1),
  missingInformation: z.array(z.string().trim().min(1).max(160)).max(10),
  potentialDuplicateOrConflict: DuplicateConflictSchema,
});

export const RawIntakeSubmissionSchema = z.object({
  rawText: z.string().trim().min(5, "Report text must be at least 5 characters.").max(3000),
  channel: z
    .enum(["radio", "municipal_feed", "field_sms", "operator_form"])
    .optional()
    .default("operator_form"),
});
