import type { Profile } from "./profile";

export function maskEmail(email: string): string {
  const [user = "", domain = ""] = email.split("@");
  const visible = user.slice(0, 1);
  return `${visible}${"*".repeat(Math.max(1, user.length - 1))}@${domain}`;
}

export function exportData(profile: Profile): Record<string, string> {
  return {
    id: profile.id,
    email: profile.email,
    displayName: profile.displayName,
    createdAt: profile.createdAt,
  };
}

export function anonymize(profile: Profile): Profile {
  return { ...profile, email: `deleted+${profile.id}@orange.invalid`, displayName: "Deleted user" };
}
