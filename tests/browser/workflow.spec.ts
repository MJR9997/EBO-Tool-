import { pdfFixture } from "../pdf-fixture.mjs";
import { test, expect } from "@playwright/test";
test("private project, TGML design, point mapping, persistence and review export", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByLabel("Email address").fill("browser@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("browser-test-password-123");
  const setup = page.getByLabel("Workspace setup code");
  if (await setup.isVisible()) await setup.fill("cloudflare-browser-code");
  const create = page.getByRole("button", { name: "Create private account" });
  if (await create.isVisible()) await create.click();
  else await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Create first project" }),
  ).toBeVisible();
  {
    await page.getByRole("button", { name: "Create first project" }).click();
    await page.getByLabel("Project name", { exact: true }).fill("Browser AHU");
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
  }
  await expect(
    page.getByRole("heading", { name: "Design workspace", exact: true }),
  ).toBeVisible();
  if (process.env.EBO_PLATFORM === "local")
    await expect(page.locator(".private-badge")).toContainText("Local PC");
  await page.screenshot({ path: "/tmp/ebo-design-empty.png", fullPage: true });
  await page
    .getByRole("button", { name: "Project references", exact: true })
    .click();
  await page.getByLabel("Reference type", { exact: true }).selectOption("sop");
  await page.locator("input[type=file]").setInputFiles({
    name: "sequence.pdf",
    mimeType: "application/pdf",
    buffer: pdfFixture(),
  });
  await expect(page.locator(".document-text")).toContainText(
    "SOP sample engineering input.",
  );
  await page.getByLabel("Reference type", { exact: true }).selectOption("tgml");
  await page.locator("input[type=file]").setInputFiles({
    name: "fan.tgml",
    mimeType: "application/xml",
    buffer: Buffer.from(
      '<Tgml><Component Name="SupplyFan" Width="100" Height="100"><Ellipse Width="90" Height="90" Fill="#77aa88"/><Line X1="0" Y1="45" X2="90" Y2="45" Stroke="#334433" StrokeWidth="4"/><Bind Name="Run"/></Component></Tgml>',
    ),
  });
  await expect(
    page.getByText("fan.tgml", { exact: true }).first(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Equipment library", exact: true })
    .click();
  await expect(page.getByText("SupplyFan", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).first().click();
  await expect(page.locator(".canvas-instance")).toHaveCount(1);
  await page
    .getByRole("button", { name: "I/O & bindings", exact: true })
    .click();
  await page.getByRole("button", { name: "Add point", exact: true }).click();
  await page.getByLabel("Equipment tag row 1", { exact: true }).fill("FAN-01");
  await page
    .getByLabel("Point name row 1", { exact: true })
    .fill("Actual_Fan_Run");
  await page.locator("tbody select").first().selectOption("DI");
  await page
    .getByLabel("EBO object path row 1", { exact: true })
    .fill("/AHU/Fan/Run");
  await page
    .getByRole("button", { name: "Instance bindings", exact: true })
    .click();
  await page
    .getByLabel("FAN-01 Run mapping", { exact: true })
    .selectOption({ label: "Actual_Fan_Run · DI · FAN-01" });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Project saved", { exact: true })).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "I/O & bindings", exact: true })
    .click();
  await expect(
    page.getByLabel("Point name row 1", { exact: true }),
  ).toHaveValue("Actual_Fan_Run");
  await page
    .getByRole("button", { name: "Validate & export", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Validation report" }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download review package" }).click();
  expect((await download).suggestedFilename()).toBe("ebo-review-package.zip");
  await page
    .getByRole("button", { name: "Engineering assistant", exact: true })
    .click();
  await expect(
    page.getByText("Disconnected · server API key required"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Send request" }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Design workspace", exact: true })
    .click();
  await page.screenshot({
    path: "/tmp/ebo-design-imported.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "/tmp/ebo-mobile.png", fullPage: true });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
