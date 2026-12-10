import type { SupplyCategory } from "@/lib/types";
import type { AuthoritativeScenarioState } from "@/lib/verifier";
import type {
  SpecialistRejectionReason,
  SupplyAssessment,
  SupplyCategoryBalance,
} from "./types";

const CATEGORY_LABELS: Record<SupplyCategory, string> = {
  potable_water: "Potable Water Cases",
  medical_kits: "Medical & Trauma Kits",
  emergency_rations: "Emergency MRE Rations",
  power_comms: "Power & Comms Units",
  shelter_blankets: "Thermal Shelter Kits",
};

/**
 * Supply Specialist: audits warehouse inventory against total emergency demand
 * and identifies sufficient vs insufficient supply categories.
 */
export function runSupplySpecialist(
  state: AuthoritativeScenarioState
): SupplyAssessment {
  const start = Date.now();

  const availableByCat = new Map<SupplyCategory, number>();
  const warehouseRecommendations = state.warehouses.map((wh) => {
    let total = 0;
    for (const item of wh.inventory) {
      availableByCat.set(
        item.category,
        (availableByCat.get(item.category) ?? 0) + item.quantity
      );
      total += item.quantity;
    }
    return {
      warehouseId: wh.id,
      warehouseCode: wh.code,
      totalUnits: total,
    };
  });

  const demandByCat = new Map<SupplyCategory, number>();
  for (const req of state.requests) {
    for (const item of req.requestedSupplies) {
      demandByCat.set(
        item.category,
        (demandByCat.get(item.category) ?? 0) + item.quantity
      );
    }
  }

  const categories = Object.keys(CATEGORY_LABELS) as SupplyCategory[];
  const balances: SupplyCategoryBalance[] = categories.map((category) => {
    const totalAvailable = availableByCat.get(category) ?? 0;
    const totalRequested = demandByCat.get(category) ?? 0;
    const shortfall = Math.max(0, totalRequested - totalAvailable);
    return {
      category,
      label: CATEGORY_LABELS[category],
      totalAvailable,
      totalRequested,
      shortfall,
      status: shortfall > 0 ? "SHORTAGE" : "SUFFICIENT",
    };
  });

  const shortageBalances = balances.filter((b) => b.status === "SHORTAGE");
  const shortageCategories = shortageBalances.map((b) => b.category);

  const rejectedItems: SpecialistRejectionReason[] = shortageBalances.map(
    (b) => ({
      entity: b.label,
      reason: `Insufficient stock: ${b.totalAvailable} available vs ${b.totalRequested} requested (shortfall ${b.shortfall}).`,
    })
  );

  return {
    balances,
    shortageCategories,
    warehouseRecommendations,
    trace: {
      specialistId: "supply",
      specialistName: "Supply Specialist",
      inputProcessed: `${state.warehouses.length} warehouses, ${state.requests.length} emergency requests`,
      decisionOrRecommendation:
        shortageCategories.length === 0
          ? "All 5 supply categories have sufficient aggregate warehouse stock."
          : `Identified stock shortfall in ${shortageCategories.length} category(ies): ${shortageCategories.join(", ")}.`,
      outputPassedToOrchestrator: `recommendedWarehouses=${warehouseRecommendations.map((w) => w.warehouseCode).join(",")}, shortages=${shortageCategories.length}`,
      status: shortageCategories.length > 0 ? "PARTIAL" : "ACCEPTED",
      rejectedItems,
      durationMs: Math.max(1, Date.now() - start),
    },
  };
}
