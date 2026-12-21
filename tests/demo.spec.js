import { test, expect } from "@playwright/test";
import QRCode from "qrcode";
async function demo(page, role) {
  await page.goto("/");
  await page
    .locator(".roleCard")
    .filter({ hasText: new RegExp("^" + role) })
    .click();
  await expect(page.locator("aside")).toBeVisible();
}
async function fits(page) {
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    )
    .toBeLessThanOrEqual(0);
}
test("registration, profile, booking, doctor decision and check-in", async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/");
  await expect(page.locator(".qr")).toBeVisible();
  await page.screenshot({ path: "test-results/landing.png" });
  await page.getByText("Create health ID").click();
  await page.getByLabel("Full name").fill("Demo User");
  await page.getByLabel("Date of birth").fill("1997-02-14");
  await page.getByLabel("Email address").fill("demo.patient@example.org");
  await page.locator("[name=password]").fill("Sample@123");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.locator(".code")).toContainText("MID-");
  const code = await page.locator(".code").innerText();
  await page.getByText("Edit my profile").click();
  await page.getByLabel("Phone").fill("0000000000");
  await page.getByText("Save and continue").click();
  await page.getByLabel("Blood group").selectOption("B+");
  await page.getByLabel("Allergies").fill("Demo allergy");
  await page.getByText("Save and continue").click();
  await expect(page.getByText("Document type")).toBeVisible();
  await page.reload();
  await expect(page.locator(".chips")).toContainText("Demo allergy");
  await page.getByText("Appointments", { exact: true }).click();
  await page.getByRole("button", { name: "Book appointment" }).click();
  await page.getByRole("radio").first().check();
  await page.getByLabel("Reason for visit").fill("Demo review");
  await page.getByText("Request appointment").click();
  await expect(page.locator(".badge")).toHaveText("Pending");
  const doctor = await browser.newPage();
  await demo(doctor, "Doctor");
  await doctor.getByText("Patient summary").click();
  await expect(doctor.locator("dl")).toContainText("Demo allergy");
  await doctor.goBack();
  await doctor.getByText("Accept", { exact: true }).click();
  await doctor.getByRole("button", { name: "Confirm" }).click();
  await expect(doctor.getByText("No pending requests.")).toBeVisible();
  await page.reload();
  await expect(page.locator(".badge")).toHaveText("Accepted");
  await doctor.close();
  const desk = await browser.newPage({ viewport: { width: 360, height: 820 } });
  await demo(desk, "Reception");
  await desk.getByLabel("Patient ID").fill(code);
  await desk.getByRole("button", { name: "Look up" }).click();
  await desk.getByLabel("Reason for admission").fill("Check in");
  await fits(desk);
  await desk.getByRole("button", { name: "Admit", exact: true }).click();
  await expect(desk.locator("tbody")).toContainText("Demo User");
  await fits(desk);
  await desk.getByRole("button", { name: "Discharge", exact: true }).click();
  await desk.getByRole("button", { name: "Confirm discharge" }).click();
  await expect(desk.getByText("No active admissions.")).toBeVisible();
  await desk.close();
});
test("mobile, offline red flag and dispatch simulation", async ({
  page,
  browser,
  context,
}) => {
  await page.setViewportSize({ width: 360, height: 810 });
  await page.goto("/");
  await expect(page.locator(".qr")).toBeVisible();
  await fits(page);
  await page.screenshot({ path: "test-results/mobile.png" });
  await demo(page, "Patient");
  await expect(page.locator(".qr")).toBeVisible();
  await fits(page);
  await page.screenshot({ path: "test-results/dashboard.png", fullPage: true });
  await page.goto("/doctor/dashboard");
  await expect(page).toHaveURL(/patient\/dashboard/);
  await page.getByText("Open first aid").click();
  await page.getByLabel("Symptoms").fill("Chest pain and sweating");
  await page.getByText("Send", { exact: true }).click();
  await expect(
    page.getByText("Possible emergency", { exact: false }),
  ).toBeVisible();
  await context.grantPermissions([]);
  await page.getByText("Call ambulance (demo)").click();
  await page.getByLabel("Pickup address").fill("Sample address");
  await fits(page);
  await page.getByText("Send demo request").click();
  await expect(page.locator(".badge")).toHaveText("Requested");
  const desk = await browser.newPage();
  await demo(desk, "Reception");
  await desk.getByText("Ambulance", { exact: true }).click();
  for (const stage of ["DISPATCHED", "ARRIVED", "CLOSED"]) {
    await desk.locator("select").selectOption(stage);
    await expect(desk.locator(".badge")).toHaveText(
      stage[0] + stage.slice(1).toLowerCase(),
    );
  }
  await expect(page.locator(".badge")).toHaveText("Closed", { timeout: 15000 });
  await desk.close();
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 12.9, longitude: 77.5 });
  await page.goto("/patient/dashboard");
  await page.getByRole("button", { name: "Emergency" }).click();
  await expect(page.getByText("Location received")).toBeVisible();
  await page.getByLabel("Symptoms").fill("Demo symptoms");
  await page.getByText("Send demo request").click();
  await expect(page.getByText("View on OpenStreetMap")).toBeVisible();
  await fits(page);
});

test("reception scans a synthetic QR camera feed at phone width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript((qr) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 480;
      const ctx = canvas.getContext("2d");
      const image = new Image();
      image.src = qr;
      await image.decode();
      const stream = canvas.captureStream(10);
      const timer = setInterval(() => {
        if (!stream.active) clearInterval(timer);
        else ctx.drawImage(image, 0, 0);
      }, 100);
      return stream;
    };
  }, await QRCode.toDataURL("MID-7K3F-92QX", { width: 480 }));
  await demo(page, "Reception");
  await page.getByText("Scan QR").click();
  await expect(page.getByText("Aarav Mehta")).toBeVisible({ timeout: 15000 });
  await expect(page.getByLabel("Patient ID")).toHaveValue("MID-7K3F-92QX");
  await fits(page);
});
