// Keep post-auth navigation within known protected pages; start in the finder.
export function authDestination(value: unknown): string {
  return value === "/account" || value === "/email-finder" || value === "/email-verifier" || value === "/domain-search" ? value : "/email-finder";
}
