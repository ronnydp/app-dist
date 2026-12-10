import type { OrderStatus } from "../../types";
import { roundMoney } from "./money";

export function orderSaleAmount(order: { total: number; status: OrderStatus; discount: number }): number {
  if (!isCountedOrder(order)) return 0;
  return order.status === "partial" ? roundMoney(order.total - order.discount) : order.total;
}

export function isCountedOrder(order: { status: OrderStatus }): boolean {
  return order.status !== "rejected" && order.status !== "cancelled";
}

export function parseOrderDiscount(value: string, total: number): number | null {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const discount = Number(normalized);
  return Number.isFinite(discount) && discount <= total ? discount : null;
}
