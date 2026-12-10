import { AFFECTED_LOCATIONS, EMERGENCY_REQUESTS } from "@/lib/data";
import type { SupplyCategory, UrgencyLevel } from "@/lib/types";
import type { ExtractedEmergencyReport, ExtractedSupplyItem } from "./types";

interface SupplyPattern {
  category: SupplyCategory;
  label: string;
  unit: string;
  regex: RegExp;
}

const SUPPLY_PATTERNS: SupplyPattern[] = [
  {
    category: "medical_kits",
    label: "Trauma & Cholera Kits",
    unit: "kits",
    regex: /(\d+)\s*(?:trauma|medical|first[- ]aid|cholera|insulin)?\s*(?:kits?|packs?|modules?)\b(?:\s+of\s+(?:medical|trauma))?/i,
  },
  {
    category: "potable_water",
    label: "Potable Water Cases",
    unit: "cases",
    regex: /(\d+)\s*(?:cases?|bottles?|liters?|litres?)?\s*(?:of\s+)?(?:potable\s+)?water(?:\s+cases?)?/i,
  },
  {
    category: "emergency_rations",
    label: "MRE Rations",
    unit: "packs",
    regex: /(\d+)\s*(?:mre|ration|food|meal)\s*(?:packs?|kits?|boxes?)?/i,
  },
  {
    category: "power_comms",
    label: "Portable Generators / Comms",
    unit: "units",
    regex: /(\d+)\s*(?:generators?|inverters?|vhf|radios?|repeaters?|pump\s+controls?|units?)\b/i,
  },
  {
    category: "shelter_blankets",
    label: "Thermal Shelter Kits",
    unit: "kits",
    regex: /(\d+)\s*(?:thermal\s+)?(?:shelter\s+kits?|blankets?|tents?)/i,
  },
];

function extractUrgency(text: string): UrgencyLevel {
  if (
    /\b(critical|life[- ]threatening|emergency|immediate|trapped|trauma|insulin|dying|urgent)\b/i.test(
      text
    )
  ) {
    return "critical";
  }
  if (/\b(high|rising|seepage|stranded|evacuees|priority)\b/i.test(text)) {
    return "high";
  }
  return "moderate";
}

function extractAffectedPopulation(text: string): number | null {
  const match = text.match(
    /\b(\d{1,5})\s+(?:people|persons|residents|evacuees|seniors|patients|citizens|affected)\b/i
  );
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Pure deterministic structured-report parser used when Gemini is unavailable,
 * times out, exceeds quota, or returns invalid output.
 */
export function parseEmergencyReportDeterministically(
  rawText: string
): ExtractedEmergencyReport {
  const cleanText = rawText.trim();
  const lower = cleanText.toLowerCase();

  // Match authoritative location by code, name, or sector
  const matchedLocation =
    AFFECTED_LOCATIONS.find(
      (loc) =>
        lower.includes(loc.code.toLowerCase()) ||
        lower.includes(loc.name.toLowerCase()) ||
        lower.includes(loc.sector.toLowerCase())
    ) ?? null;

  const requestedSupplies: ExtractedSupplyItem[] = [];
  const seenCategories = new Set<SupplyCategory>();

  for (const pattern of SUPPLY_PATTERNS) {
    const match = cleanText.match(pattern.regex);
    if (match && match[1]) {
      const qty = Number.parseInt(match[1], 10);
      if (Number.isFinite(qty) && qty > 0 && !seenCategories.has(pattern.category)) {
        seenCategories.add(pattern.category);
        requestedSupplies.push({
          category: pattern.category,
          label: pattern.label,
          quantity: qty,
          unit: pattern.unit,
        });
      }
    }
  }

  const urgency = extractUrgency(cleanText);
  const affectedPopulation = extractAffectedPopulation(cleanText);

  const missingInformation: string[] = [];
  if (!matchedLocation) {
    missingInformation.push("Location could not be matched to a River Basin sector.");
  }
  if (requestedSupplies.length === 0) {
    missingInformation.push("Specific supply categories and positive quantities missing.");
  }
  if (affectedPopulation === null) {
    missingInformation.push("Affected population count not specified.");
  }

  const relatedRequests = matchedLocation
    ? EMERGENCY_REQUESTS.filter((r) => r.locationId === matchedLocation.id)
    : [];

  let confidence = 0.4;
  if (matchedLocation) confidence += 0.3;
  if (requestedSupplies.length > 0) confidence += 0.25;
  if (affectedPopulation !== null) confidence += 0.05;
  confidence = Math.min(0.95, Number(confidence.toFixed(2)));

  return {
    reportDescription: cleanText.slice(0, 280),
    locationQuery: matchedLocation?.name ?? "",
    matchedLocationId: matchedLocation?.id ?? null,
    requestedSupplies,
    urgency,
    affectedPopulation,
    reportLanguage: "en",
    confidence,
    missingInformation,
    potentialDuplicateOrConflict: {
      isPotentialDuplicate: relatedRequests.length > 0,
      isConflicting: false,
      relatedRequestIds: relatedRequests.map((r) => r.id),
      reason:
        relatedRequests.length > 0
          ? `Matches existing location ${matchedLocation?.name} (${relatedRequests.map((r) => r.id).join(", ")})`
          : undefined,
    },
  };
}
