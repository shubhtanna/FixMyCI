export interface Profile {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function createProfile(id: string, email: string, displayName: string, now: Date): Profile {
  if (!EMAIL.test(email)) throw new Error(`invalid email "${email}"`);
  const name = displayName.trim();
  if (name.length < 2 || name.length > 40) throw new Error("display name must be 2–40 characters");
  return { id, email: email.toLowerCase(), displayName: name, createdAt: now.toISOString() };
}

export function initials(profile: Profile): string {
  return profile.displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export function changeEmail(profile: Profile, email: string): Profile {
  if (!EMAIL.test(email)) throw new Error(`invalid email "${email}"`);
  return { ...profile, email: email.toLowerCase() };
}
