import { test, expect } from "@playwright/test";
const fan =
  '<Tgml><Component Name="MyFan" Width="100" Height="100"><Ellipse Width="90" Height="90" Fill="#88aadd"/><Line X1="0" Y1="45" X2="90" Y2="45" Stroke="#4057a6" StrokeWidth="4"/><Bind Name="Run"/><Script><![CDATA[function change(evt){return evt;}]]></Script></Component></Tgml>';
test("manual library, missing TGML requests, template generation, persistence, direct graphic export and responsive slate-blue UI", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/");
  await page.getByLabel("Email address").fill("browser@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("browser-test-password-123");
  const setup = page.getByLabel("Workspace setup code");
  if (await setup.isVisible()) await setup.fill("cloudflare-browser-code");
  await page.getByRole("button", { name: "Create private account" }).click();
  await page.getByRole("button", { name: "Create first graphic" }).click();
  await page.getByLabel("Graphic name", { exact: true }).fill("My AHU graphic");
  await page
    .getByRole("button", { name: "Create graphic", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "My AHU graphic", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "I/O & bindings", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Sequence & logic", exact: true }),
  ).toHaveCount(0);
  await page.screenshot({
    path: "/tmp/ebo-graphics-empty.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Templates", exact: true }).click();
  await page.getByLabel("Template name", { exact: true }).fill("AHU");
  await page
    .getByRole("button", { name: "Add equipment", exact: true })
    .click();
  await page
    .getByLabel("Equipment label 1", { exact: true })
    .fill("Supply fan");
  await page
    .getByRole("button", { name: "Save template", exact: true })
    .click();
  await expect(page.getByText("Template saved", { exact: true })).toBeVisible();
  // The chatbot asks for the user's TGML, and leaves the canvas unchanged.
  await page
    .getByRole("button", { name: "Generate graphic", exact: true })
    .click();
  await expect(page.locator(".chat-message.assistant").last()).toContainText(
    "please add or choose TGML",
  );
  await page
    .getByRole("button", { name: "Add Supply fan TGML", exact: false })
    .click();
  await page.getByLabel("Symbol name", { exact: true }).fill("My standard fan");
  await page.getByLabel("TGML symbol file").setInputFiles({
    name: "my-fan.tgml",
    mimeType: "application/xml",
    buffer: Buffer.from(fan),
  });
  await expect(page.getByLabel("Component inside this file")).toHaveValue("0");
  await page
    .getByRole("button", { name: "Save symbol to library", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Try generation again", exact: true })
    .last()
    .click();
  await expect(page.locator(".canvas-instance")).toHaveCount(1);
  await expect(page.locator(".chat-message.assistant").last()).toContainText(
    "Generated AHU",
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: "/tmp/ebo-graphics-generated.png",
    fullPage: true,
  });
  // Manually edit and save, then reuse the same library in another graphic.
  await page.locator(".canvas-instance").first().click();
  await page.getByLabel("Equipment label", { exact: true }).fill("SF-01");
  await page.getByRole("button", { name: "Save graphic", exact: true }).click();
  await expect(page.getByText("Graphic saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator(".canvas-instance text")).toHaveText(["SF-01"]);
  await page
    .getByRole("button", { name: "My symbol library", exact: false })
    .click();
  await expect(
    page.getByText("My standard fan", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "/tmp/ebo-graphics-library.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "New graphic", exact: true }).click();
  await page.getByLabel("Graphic name", { exact: true }).fill("Second graphic");
  await page
    .getByRole("button", { name: "Create graphic", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Graphics chat", exact: true })
    .click();
  // Reload resets the chat default to open at desktop widths.
  if (!(await page.getByLabel("Graphics chat message").isVisible()))
    await page
      .getByRole("button", { name: "Graphics chat", exact: true })
      .click();
  await page.getByLabel("Graphics chat message").fill("Generate AHU");
  await page
    .getByRole("button", { name: "Send chat message", exact: true })
    .click();
  await expect(page.locator(".canvas-instance")).toHaveCount(1);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export TGML", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("graphic.tgml");
  await page.getByLabel("Chat settings", { exact: true }).click();
  await expect(
    page.getByText("AI is not connected. Template commands are ready.", {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  // Match the reference's navy sidebar, slate-blue hero and readable font size.
  const styles = await page.locator(".hero").evaluate((e) => ({
    background: getComputedStyle(e).backgroundImage,
    fontSize: getComputedStyle(e.querySelector("h1")!).fontSize,
  }));
  expect(styles.background).toContain("gradient");
  expect(parseInt(styles.fontSize)).toBeGreaterThanOrEqual(29);
  await page
    .getByRole("button", { name: "Close graphics chat", exact: true })
    .click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "/tmp/ebo-graphics-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Templates", exact: true }).click();
  await page.getByRole("button", { name: "AHU", exact: true }).click();
  await page.screenshot({
    path: "/tmp/ebo-templates-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
