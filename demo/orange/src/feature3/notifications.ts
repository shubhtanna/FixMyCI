import type { Preferences } from "./preferences";

export type Channel = "email" | "push" | "sms";
export type Topic = "orders" | "marketing" | "security";

/** Security mail always goes out; marketing only with consent. */
export function channelsFor(topic: Topic, prefs: Preferences, hasPhone: boolean): Channel[] {
  if (topic === "security") return hasPhone ? ["email", "sms"] : ["email"];
  if (topic === "marketing") return prefs.newsletter ? ["email"] : [];
  return ["email", "push"];
}

export function quietHours(hour: number): boolean {
  return hour >= 22 || hour < 7;
}
