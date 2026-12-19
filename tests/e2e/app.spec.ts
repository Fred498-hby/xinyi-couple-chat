import { expect, test, type Page } from '@playwright/test';
import { readFile, stat } from 'node:fs/promises';

function trackBrowserErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function openDemo(page: Page) {
  await page.goto('/#/');
  await page.getByRole('button', { name: /先看一份示例解读/ }).click();
  await expect(page).toHaveURL(/#\/result/);
  await expect(page.locator('.report-headline')).toBeVisible();
  await expect.poll(async () => page.evaluate(() => window.scrollY)).toBe(0);
}

async function expectNoHorizontalOverflow(page: Page) {
  const sizes = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(sizes.scrollWidth).toBeLessThanOrEqual(sizes.innerWidth + 1);
}

test('landing → compose → sample report, with all core sections rendered', async ({ page }) => {
  const errors = trackBrowserErrors(page);
  await page.goto('/#/');
  await expect(page.locator('.hero-title')).toContainText('把没说出口的');
  await expectNoHorizontalOverflow(page);

  await page.locator('.hero-actions .btn-primary').click();
  await expect(page).toHaveURL(/#\/compose/);
  await expect(page.locator('.compose-title')).toContainText('把你们的对话');

  await page.locator('.sample-tab', { hasText: '回复变慢' }).click();
  await expect(page.locator('#chat-input')).toHaveValue(/我没事，你忙吧。/);
  await expect(page.locator('.thread-row')).toHaveCount(15);
  await expect(page.locator('.analyze-button')).toBeEnabled();

  await page.locator('.analyze-button').click();
  await expect(page).toHaveURL(/#\/result/);
  await expect(page.locator('.report-headline')).toContainText('在等一个回应');
  await expect(page.locator('.emotion-card')).toHaveCount(6);
  await expect(page.locator('.subtext-card')).toHaveCount(5);
  await expect(page.locator('.friction-card')).toHaveCount(4);
  await expect(page.locator('.rewrite-card')).toHaveCount(4);
  await expect(page.locator('.balance-bar')).toBeVisible();
  await expect.poll(async () => page.evaluate(() => window.scrollY)).toBe(0);
  await expectNoHorizontalOverflow(page);

  // Details can be opened to show why a line was interpreted that way.
  await page.locator('.subtext-why summary').first().click();
  await expect(page.locator('.subtext-why[open] .cue-chip')).toBeVisible();

  // Copying a rewrite flows through the clipboard and shows a toast.
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.locator('.copy-button').first().click();
  await expect(page.locator('.toast')).toContainText('已复制这句建议');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.length).toBeGreaterThan(15);

  expect(errors).toEqual([]);
});

test('inline validation, a healthy conversation, and the “no friction” reading', async ({ page }) => {
  const errors = trackBrowserErrors(page);
  await page.goto('/#/compose');
  const textarea = page.locator('#chat-input');
  await textarea.fill('今天下班晚一点\n我们晚点聊');
  await expect(page.locator('.form-errors')).toContainText('没有识别到说话人');
  await expect(page.locator('.analyze-button')).toBeDisabled();

  await textarea.fill(
    [
      '我：我今天有点难过，工作上的事被否定了。',
      'TA：别难过，我在呢。想说说发生了什么吗？',
      '我：谢谢你愿意听我说。',
      'TA：抱抱你，有我在。',
    ].join('\n'),
  );
  await expect(page.locator('.thread-row')).toHaveCount(4);
  await expect(page.locator('.form-errors')).toHaveCount(0);
  await expect(page.locator('.analyze-button')).toBeEnabled();
  await page.locator('.analyze-button').click();
  await expect(page).toHaveURL(/#\/result/);
  await expect(page.locator('.report-headline')).toContainText('说得很清楚');
  await expect(page.locator('.clear-communication-card')).toBeVisible();
  await expect(page.locator('.no-friction-card')).toBeVisible();
  await expect(page.locator('.friction-card')).toHaveCount(0);
  await expect(page.locator('.subtext-card')).toHaveCount(0);
  await expect(page.locator('.strength-item')).toHaveCount(3);
  await expect(page.locator('.weather-pill')).toContainText('晴朗');
  await expect.poll(async () => page.evaluate(() => window.scrollY)).toBe(0);
  await expectNoHorizontalOverflow(page);
  expect(errors).toEqual([]);
});

test('sharing creates a working read-only link and can anonymise nicknames', async ({ page }) => {
  const errors = trackBrowserErrors(page);
  await openDemo(page);
  await page.locator('.report-toolbar-actions').getByRole('button', { name: /分享解读/ }).click();
  const modal = page.locator('.share-modal');
  await expect(modal).toBeVisible();
  await page.waitForTimeout(320);

  const urlInput = page.locator('#share-url');
  const namedUrl = await urlInput.inputValue();
  expect(namedUrl).toContain('#/share?d=');
  expect(namedUrl.length).toBeLessThan(3500);

  await page.locator('.share-toggle').click();
  const anonUrl = await urlInput.inputValue();
  expect(anonUrl).not.toBe(namedUrl);
  expect(anonUrl).toContain('#/share?d=');

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: /^复制链接$/ }).click();
  await expect(page.locator('.toast')).toContainText('分享链接已复制');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(anonUrl);

  await page.getByRole('button', { name: '关闭分享窗口' }).click();
  await expect(modal).toHaveCount(0);

  await page.goto(anonUrl);
  await expect(page.locator('.shared-banner')).toContainText('朋友分享的解读');
  await expect(page.locator('.report-headline')).toContainText('我在等一个回应');
  await expect(page.locator('.report-id-text')).toContainText('我 × TA');
  await expect(page.locator('.report-toolbar-actions')).not.toContainText('重新解读');
  await expectNoHorizontalOverflow(page);

  await page.locator('.shared-banner .btn').click();
  await expect(page).toHaveURL(/#\/compose/);
  expect(errors).toEqual([]);
});

test('the share card download produces a valid PNG', async ({ page }, testInfo) => {
  const errors = trackBrowserErrors(page);
  await openDemo(page);
  const downloadPromise = page.waitForEvent('download');
  await page.locator('.report-toolbar-actions').getByRole('button', { name: /下载卡片/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^xinyi-report-\d{8}\.png$/);
  const target = testInfo.outputPath('xinyi-card.png');
  await download.saveAs(target);
  const info = await stat(target);
  expect(info.size).toBeGreaterThan(60_000);
  const bytes = await readFile(target);
  expect([...bytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  await expect(page.locator('.toast')).toContainText('分享卡片已生成');
  expect(errors).toEqual([]);
});

test('safety language receives a prominent support card, and broken share links recover', async ({ page }) => {
  const errors = trackBrowserErrors(page);
  await page.goto('/#/compose');
  await page.locator('#chat-input').fill(
    ['我：我真的不想活了，感觉撑不下去了', 'TA：你别吓我，我现在就回来'].join('\n'),
  );
  await page.locator('.analyze-button').click();
  await expect(page).toHaveURL(/#\/result/);
  await expect(page.locator('.report-headline')).toContainText('先保护安全');
  await expect(page.locator('.safety-card--urgent')).toContainText('请先把安全放在第一位');
  await expect(page.locator('.safety-card--urgent')).toContainText('12356');
  await expect(page.locator('.report-summary')).toContainText('安全');
  await expectNoHorizontalOverflow(page);

  await page.goto('/#/share?d=this-is-not-a-valid-payload');
  await expect(page.locator('.share-error-page')).toBeVisible();
  await expect(page.locator('.share-error-page')).toContainText('没能被完整打开');
  await page.locator('.share-error-actions .btn-primary').click();
  await expect(page).toHaveURL(/#\/compose/);
  expect(errors).toEqual([]);
});

test('edit, reopen, and clear a local report', async ({ page }) => {
  const errors = trackBrowserErrors(page);
  await openDemo(page);
  await page.locator('.report-toolbar-actions').getByRole('button', { name: /重新解读/ }).click();
  await expect(page).toHaveURL(/#\/compose/);
  await expect(page.locator('#chat-input')).toHaveValue(/小满：你今天还回来吃饭吗？/);
  await expect(page.locator('.thread-row')).toHaveCount(15);

  await page.locator('.analyze-button').click();
  await expect(page).toHaveURL(/#\/result/);
  await expect(page.locator('.report-headline')).toBeVisible();

  await page.locator('.danger-link').click();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.locator('.hero-title')).toBeVisible();
  const storageCount = await page.evaluate(() => window.sessionStorage.length);
  expect(storageCount).toBe(0);

  // A stale result URL without a local result safely returns to the composer.
  await page.goto('/#/result');
  await expect(page).toHaveURL(/#\/compose/);
  expect(errors).toEqual([]);
});

