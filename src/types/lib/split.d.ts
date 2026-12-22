// Types for lib/split.js (who owes whom for a plan's bill; see that file).
export interface Bill {
  currency: string;
  paidBy: string;
  items: { id: string; name: string; cents: number; sharedBy: string[] }[];
  tipCents: number;
  taxCents: number;
  paidUp: string[];
}
export interface Transfer {
  from: string;
  to: string;
  cents: number;
}
export declare function toCents(value: string | number): number | null;
export declare function normalizeBill(raw: unknown, memberIds: Set<string> | null, formerIds?: Iterable<string> | null): Bill | null;
export declare function equalBill(args: { totalCents: number; paidBy: string; members: string[]; currency?: string; name?: string }): Bill | null;
export declare function billTotals(bill: Bill): { subtotal: number; tip: number; tax: number; total: number };
export declare function shares(bill: Bill, memberIds: Iterable<string>): Record<string, number>;
export declare function balances(bill: Bill, memberIds: Iterable<string>): Record<string, number>;
export declare function settle(net: Record<string, number>): Transfer[];
export declare function mergeMemberBill(stored: Bill | null | undefined, incoming: Bill | null | undefined, callerId: string | null): Bill | null;
export declare function billScreenModel(
  plan: { bill?: unknown } | null | undefined,
  members: { id: string; name?: string; pending?: boolean }[],
  callerId: string | null,
  formerIds?: Iterable<string> | null,
): { people: { id: string; name: string; left?: boolean }[]; bill: Bill | null; me: string | null; paidMe: boolean };
export declare function participantsOf(bill: Bill, memberIds?: Iterable<string>): string[];
