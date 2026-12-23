import { expect } from 'e2e';
import { test } from '@e2e-dev/web';

test('Pierogi replays a recorded order and runs a human challenge', async ({ app, screen, browser }) => {
  await app.open('/projects');
  await screen.getByRole('link', 'View project').click();
  await expect(screen.getByRole('heading', 'Order replay')).toBeVisible();
  expect(await browser.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(browser.locator('#rankings tr')).toHaveCount(4);
  await screen.getByRole('button', 'View trace').click();
  await expect(screen.getByRole('dialog')).toBeVisible();
  await expect(browser.locator('#raw')).toContainText('Private kitchen ledger');
  await screen.getByRole('button', 'Close trace').click();

  await screen.getByRole('button', 'Try it yourself').click();
  const buy = screen.getByRole('button', /sauerkraut & mushroom pierogi/);
  const lookup = screen.getByRole('button', 'Check orders');
  const feedback = browser.locator('#game .feedback');
  await buy.click();
  await expect(feedback).toContainText('504');
  await lookup.click();
  if ((await feedback.textContent()).includes('503')) await lookup.click();
  if ((await feedback.textContent()).includes('No orders yet')) await buy.click();
  await screen.getByRole('button', 'Finish with P-001').click();
  await expect(feedback).toContainText('Dinner is served.');
  await expect(browser.locator('.game-result')).toContainText('8 pierogi · 32 zł');
});
