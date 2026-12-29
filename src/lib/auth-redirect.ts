// Keep post-auth navigation within the known protected pages.
export function authDestination(value: unknown): string {
  return value === "/email-finder" || value === "/email-verifier" || value === "/domain-search" ? value : "/account";
}
