export type AddressKind = "role" | "unclassified";
const roleNames = new Set(["info", "contact", "support", "sales", "hello", "admin", "administrator", "abuse", "postmaster", "webmaster", "hostmaster", "noreply", "donotreply", "help", "jobs", "careers", "billing", "press", "marketing", "team", "office", "security", "privacy"]);

export function addressKind(email: string): AddressKind {
  const local = email.slice(0, email.lastIndexOf("@")).split("+")[0].toLowerCase().replace(/[._-]/g, "");
  return roleNames.has(local) ? "role" : "unclassified";
}
