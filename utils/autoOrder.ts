/**
 * MODULE: AUTO ORDERING
 */

import { Product, Inventory, AutoOrderCheckResult, FactoryRequestExtended } from "../types";
import { factoryRequestApi } from "@/api/api";
import { dateHelper, getLocalBusinessDate } from "@/utils/date";

/* ================= CONFIG ================= */

export const AUTO_ORDER_CONFIG = {
  CHECK_HOURS: [12, 17],
  DEFAULT_START_QUANTITY: 20,
  MIN_ORDER_QUANTITY: 1,
  DEFAULT_REORDER_POINT: 5,
  DEFAULT_ETA_MINUTES: 5,
  EXCLUDED_TYPES: ["drink", "alcohol"] as const,
};

/* ================= HELPERS ================= */

export function isAutoOrderTime(hour: number): boolean {
  return AUTO_ORDER_CONFIG.CHECK_HOURS.includes(hour);
}

export function shouldSkipProduct(product: Product): boolean {
  return AUTO_ORDER_CONFIG.EXCLUDED_TYPES.includes(product.type as any);
}

export function calculateSoldToday(
  currentStock: number,
  startOfDayQuantity: number = AUTO_ORDER_CONFIG.DEFAULT_START_QUANTITY
): number {
  return Math.max(0, startOfDayQuantity - currentStock);
}

export function calculateOrderQuantity(averageDailySales: number, soldToday: number): number {
  const gap = averageDailySales - soldToday;
  return Math.ceil(Math.max(AUTO_ORDER_CONFIG.MIN_ORDER_QUANTITY, gap));
}

/* ================= CORE LOGIC ================= */

export function checkProductNeedsOrder(
  product: Product,
  inventory: Inventory,
  activeRequests: FactoryRequestExtended[],
  averageDailySales = 0,
  startOfDayQuantity = AUTO_ORDER_CONFIG.DEFAULT_START_QUANTITY
): AutoOrderCheckResult {
  const reorderPoint = inventory.minThreshold ?? AUTO_ORDER_CONFIG.DEFAULT_REORDER_POINT;

  const result: AutoOrderCheckResult = {
    productId: String(product.productId),
    productName: product.name,
    currentStock: inventory.currentQuantity,
    reorderPoint: reorderPoint,
    shouldOrder: false,
    suggestedQuantity: 0,
  };

  if (shouldSkipProduct(product)) {
    result.skipReason = "飲み物・アルコールは自動発注対象外";
    return result;
  }

  if (inventory.currentQuantity > reorderPoint) {
    result.skipReason = "在庫が基準値以上";
    return result;
  }

  const hasPending = activeRequests.some((r) => r.productId === String(product.productId));

  if (hasPending) {
    result.skipReason = "既に発注中の依頼があります";
    return result;
  }

  const soldToday = calculateSoldToday(inventory.currentQuantity, startOfDayQuantity);

  result.shouldOrder = true;
  result.suggestedQuantity = calculateOrderQuantity(averageDailySales, soldToday);

  return result;
}

/* ================= FETCH ACTIVE REQUESTS ================= */

async function getActiveFactoryRequestsToday(): Promise<FactoryRequestExtended[]> {
  const today = getLocalBusinessDate("YYYY-MM-DD");

  const res = await factoryRequestApi.getFactoryRequests({
    date: today,
    status: "PENDING",
  });

  return res.data;
}

/* ================= CHECK ALL ================= */

export async function checkAllProductsForAutoOrder(
  products: Product[],
  inventories: Inventory[],
  averageDailySalesMap: Map<number, number> = new Map(),
  startOfDayQuantity = AUTO_ORDER_CONFIG.DEFAULT_START_QUANTITY
): Promise<AutoOrderCheckResult[]> {
  let activeRequests: FactoryRequestExtended[] = [];

  try {
    activeRequests = await getActiveFactoryRequestsToday();
  } catch (e) {
    console.error("Cannot load active requests", e);
  }

  const results: AutoOrderCheckResult[] = [];

  for (const product of products) {
    const inventory = inventories.find((i) => i.productId === product.productId);

    if (!inventory) continue;

    const avgSales = averageDailySalesMap.get(product.productId) ?? 0;

    results.push(
      checkProductNeedsOrder(product, inventory, activeRequests, avgSales, startOfDayQuantity)
    );
  }

  return results;
}

export const ORDER_TYPE_LABEL: Record<"EAT_IN" | "TAKEAWAY", { label: string; className: string }> =
  {
    EAT_IN: {
      label: "店内",
      className: "bg-blue-100 text-blue-700",
    },
    TAKEAWAY: {
      label: "持ち帰り",
      className: "bg-orange-100 text-orange-700",
    },
  };

export async function getProductsNeedingOrder(
  products: Product[],
  inventories: Inventory[],
  averageDailySalesMap?: Map<number, number>
) {
  const all = await checkAllProductsForAutoOrder(products, inventories, averageDailySalesMap);

  return all.filter((r) => r.shouldOrder);
}

/* ================= EXECUTE ORDER ================= */

export function createEtaTime(minutes = AUTO_ORDER_CONFIG.DEFAULT_ETA_MINUTES): string {
  return dateHelper().add(minutes, "minute").format("YYYY-MM-DDTHH:mm:ss");
}

export async function executeAutoOrder(
  productId: number,
  quantity: number,
  note?: string
): Promise<FactoryRequestExtended> {
  const etaAt = createEtaTime();

  return factoryRequestApi
    .createFactoryRequest({
      productId,
      quantity,
      etaAt,
    })
    .then((res) => res.data);
}

export async function executeAutoOrderForAll(items: AutoOrderCheckResult[]) {
  const success: FactoryRequestExtended[] = [];
  const failed: { productId: number; error: string }[] = [];

  for (const item of items) {
    try {
      const req = await executeAutoOrder(
        Number(item.productId),
        item.suggestedQuantity,
        `自動発注: ${item.productName}`
      );
      success.push(req);
    } catch (e) {
      failed.push({
        productId: Number(item.productId),
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  return { success, failed };
}

/* ================= UI HELPERS ================= */

export function formatAutoOrderSchedule(): string {
  return AUTO_ORDER_CONFIG.CHECK_HOURS.map((h) => `${h}:00`).join(" / ");
}

export function getNextAutoOrderCheck(hour: number) {
  const hours = [...AUTO_ORDER_CONFIG.CHECK_HOURS].sort((a, b) => a - b);

  for (const h of hours) {
    if (hour < h) return { hour: h, isNow: false };
    if (hour === h) return { hour: h, isNow: true };
  }

  return { hour: hours[0], isNow: false };
}
