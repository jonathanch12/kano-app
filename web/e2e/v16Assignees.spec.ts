import { expect, test, type Browser, type Page } from "@playwright/test";
import { buildUniqueEmail, requireCredentials } from "./support/credentials";

test.describe.configure({ mode: "serial" });

async function loginWithCredentials(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/$/);
}

async function createBoardAndColumn(page: Page, boardName: string) {
  await page.getByRole("button", { name: "Create board" }).first().click();
  await page.getByLabel("Board name").fill(boardName);
  await page.getByRole("dialog").getByRole("button", { name: "Create board" }).click();
  await expect(page.getByRole("link", { name: new RegExp(boardName) })).toBeVisible();

  await page.getByRole("link", { name: new RegExp(boardName) }).click();
  await expect(page).toHaveURL(/\/boards\//);

  await page.getByRole("button", { name: "Add column" }).click();
  await page.getByLabel("Column name").fill("To Do");
  await page.getByRole("button", { name: "Add column" }).click();
  await expect(page.locator("section", { hasText: "To Do" })).toBeVisible();
}

async function deleteCurrentBoard(page: Page) {
  await page.getByRole("button", { name: "Delete board" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Delete board" }).click();
  await expect(page).toHaveURL(/\/$/);
}

async function joinMemberInSecondContext(
  browser: Browser,
  creatorPage: Page,
  adminEmail: string,
  password: string,
  memberName: string
) {
  await creatorPage.getByRole("button", { name: "Members" }).click();
  const memberLink = await creatorPage.getByLabel("Member link: can edit").inputValue();
  await creatorPage.getByRole("button", { name: "Close" }).click();

  const ctx = await browser.newContext();
  const memberPage = await ctx.newPage();
  const memberEmail = buildUniqueEmail(adminEmail, "v16-member");

  await memberPage.goto("/register");
  await memberPage.getByLabel("Name").fill(memberName);
  await memberPage.getByLabel("Email").fill(memberEmail);
  await memberPage.getByLabel("Password").fill(password);
  await memberPage.getByRole("button", { name: "Create account" }).click();
  await expect(memberPage).toHaveURL(/\/login/);

  await memberPage.goto(memberLink);
  await expect(memberPage).toHaveURL(/\/login\?next=/);
  await memberPage.getByLabel("Email").fill(memberEmail);
  await memberPage.getByLabel("Password").fill(password);
  await memberPage.getByRole("button", { name: "Log in" }).click();
  await expect(memberPage).toHaveURL(new RegExp(new URL(memberLink).pathname));

  await memberPage.getByRole("button", { name: "Join" }).click();
  await expect(memberPage).toHaveURL(/\/boards\//);

  await creatorPage.reload();
  return { ctx, memberPage };
}

test.describe("V16 multiple assignees and notification deep-links E2E", () => {
  test("1. assigns two members, persists avatars across reload, and deletes board", async ({
    browser,
    page,
  }) => {
    const { email, password } = requireCredentials();
    const boardName = `V16 multi-assign ${Date.now()}`;
    const cardTitle = `V16 Card ${Date.now()}`;
    const secondName = `V16 Member ${Date.now()}`;

    await loginWithCredentials(page, email, password);
    await createBoardAndColumn(page, boardName);
    const { ctx } = await joinMemberInSecondContext(browser, page, email, password, secondName);

    const col = page.locator("section", { hasText: "To Do" });
    await col.getByRole("button", { name: "Add a card" }).click();
    await col.getByLabel("Card title").fill(cardTitle);
    await col.getByRole("button", { name: "Add card" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const group = dialog.getByRole("group", { name: "Assignees" });
    await group.getByRole("checkbox").first().check();
    await group.getByLabel(secondName).check();
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(dialog).not.toBeVisible();

    const card = col.locator("[data-card-id]", { hasText: cardTitle });
    await expect(card.getByRole("img")).toHaveCount(2);

    await page.reload();
    await expect(col.locator("[data-card-id]", { hasText: cardTitle }).getByRole("img")).toHaveCount(
      2
    );

    await ctx.close();
    await deleteCurrentBoard(page);
  });

  test("2 & 3. assignment notification opens card deep-link and reopens same notification on same board", async ({
    browser,
    page,
  }) => {
    const { email, password } = requireCredentials();
    const boardName = `V16 notif-link ${Date.now()}`;
    const cardTitle = `V16 Notify ${Date.now()}`;
    const secondName = `V16 NotifyUser ${Date.now()}`;

    await loginWithCredentials(page, email, password);
    await createBoardAndColumn(page, boardName);
    const { ctx, memberPage } = await joinMemberInSecondContext(
      browser,
      page,
      email,
      password,
      secondName
    );

    const col = page.locator("section", { hasText: "To Do" });
    await col.getByRole("button", { name: "Add a card" }).click();
    await col.getByLabel("Card title").fill(cardTitle);
    await col.getByRole("button", { name: "Add card" }).click();

    const dialog = page.getByRole("dialog");
    await dialog.getByRole("group", { name: "Assignees" }).getByLabel(secondName).check();
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(dialog).not.toBeVisible();

    // Scenario 2: second account clicks notification from dashboard -> lands on board with modal open
    await memberPage.goto("/");
    await memberPage.getByRole("button", { name: "Notifications" }).click();
    const notifRegion = memberPage.getByRole("region", { name: "Notifications" });
    await notifRegion.getByRole("link", { name: new RegExp(cardTitle) }).click();
    await expect(memberPage).toHaveURL(/\/boards\/[^?]+\?card=/);
    await expect(memberPage.getByRole("dialog")).toBeVisible();
    await expect(memberPage.getByRole("dialog").getByLabel("Title")).toHaveValue(cardTitle);

    // Scenario 3: close modal, open bell on same board, click same notification again -> reopens
    await memberPage.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    await expect(memberPage.getByRole("dialog")).not.toBeVisible();

    await memberPage.getByRole("button", { name: "Notifications" }).click();
    await memberPage
      .getByRole("region", { name: "Notifications" })
      .getByRole("link", { name: new RegExp(cardTitle) })
      .click();
    await expect(memberPage.getByRole("dialog")).toBeVisible();

    await ctx.close();
    await deleteCurrentBoard(page);
  });

  test("4. removing second account from board updates card avatar stack without reload", async ({
    browser,
    page,
  }) => {
    const { email, password } = requireCredentials();
    const boardName = `V16 remove-member ${Date.now()}`;
    const cardTitle = `V16 Remove ${Date.now()}`;
    const secondName = `V16 Removable ${Date.now()}`;

    await loginWithCredentials(page, email, password);
    await createBoardAndColumn(page, boardName);
    const { ctx } = await joinMemberInSecondContext(browser, page, email, password, secondName);

    const col = page.locator("section", { hasText: "To Do" });
    await col.getByRole("button", { name: "Add a card" }).click();
    await col.getByLabel("Card title").fill(cardTitle);
    await col.getByRole("button", { name: "Add card" }).click();

    const dialog = page.getByRole("dialog");
    const group = dialog.getByRole("group", { name: "Assignees" });
    await group.getByRole("checkbox").first().check();
    await group.getByLabel(secondName).check();
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(dialog).not.toBeVisible();

    const card = col.locator("[data-card-id]", { hasText: cardTitle });
    await expect(card.getByRole("img")).toHaveCount(2);

    await page.getByRole("button", { name: "Members" }).click();
    const memberRow = page.getByRole("dialog").locator("li", { hasText: secondName });
    await memberRow.getByRole("button", { name: /Remove/i }).click();
    await page.getByRole("dialog", { name: "Remove member" }).getByRole("button", { name: "Remove" }).click();
    await expect(page.getByRole("dialog", { name: "Board members" }).getByText(secondName)).toHaveCount(0);
    await page.getByRole("dialog", { name: "Board members" }).getByRole("button", { name: "Close" }).click();

    await expect(card.getByRole("img")).toHaveCount(1);

    await ctx.close();
    await deleteCurrentBoard(page);
  });
});
