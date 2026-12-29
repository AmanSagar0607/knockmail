import { expect, test } from "@playwright/test";

test("only requests an operator-enabled mailbox probe after the user opts in", async ({ page }) => {
  const signup = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: "http://localhost:3106" },
    data: { email: `smtp-ui-${crypto.randomUUID()}@example.org`, password: "Mailbox-ui-test-password-42!", name: "Mailbox UI Test" },
  });
  expect(signup.ok()).toBe(true);
  const submitted: { email: string; mailboxCheck: boolean }[] = [];
  await page.route("**/api/email-verifier", route => {
    const body = route.request().postDataJSON() as { email: string; mailboxCheck: boolean };
    submitted.push(body);
    return route.fulfill({ json: {
      email: body.email, domain: "example.org", checkedAt: "2026-12-29T12:00:00.000Z",
      verificationStatus: body.mailboxCheck ? "verified" : "not_checked",
      checks: {
        syntax: { status: "valid", detail: "Valid syntax." },
        dns: { status: "mx", detail: "Public MX found.", records: [{ exchange: "mx.example.org", priority: 10 }] },
        disposable: { status: "not_listed", detail: "Not listed in this snapshot.", sourceUrl: "https://github.com/disposable-email-domains/disposable-email-domains", revision: "fixture", retrievedAt: "2026-12-29T12:00:00.000Z" },
        role: { status: "not_detected", detail: "No common role name detected." },
        mailbox: { status: body.mailboxCheck ? "accepted" : "not_checked", detail: body.mailboxCheck ? "Recipient accepted. Ownership and delivery are unconfirmed." : "Mailbox check was not requested.", tls: body.mailboxCheck },
      },
      limitations: ["No email message is sent.", "Ownership and delivery are not established."],
    } });
  });
  await page.goto("/email-verifier");
  const checkbox = page.getByLabel("Include a mailbox check", { exact: true });
  await expect(checkbox).toBeEnabled();
  await expect(checkbox).not.toBeChecked();
  await page.getByLabel("Email address to verify", { exact: true }).fill("alex@example.org");
  await page.getByRole("button", { name: "Verify email", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mailbox not checked", exact: true })).toBeVisible();
  expect(submitted[0]).toEqual({ email: "alex@example.org", mailboxCheck: false });
  await checkbox.check();
  await page.getByRole("button", { name: "Verify email", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Accepted by mail server", exact: true })).toBeVisible();
  expect(submitted[1]).toEqual({ email: "alex@example.org", mailboxCheck: true });
  await expect(page.getByText("Ownership and delivery are not established.", { exact: true })).toBeVisible();
});
