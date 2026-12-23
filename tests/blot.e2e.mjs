import { expect } from 'e2e';
import { test } from '@e2e-dev/web';

async function seek(browser, seconds) {
  // The transport fades in only after the audio buffer has decoded.
  await expect(browser.locator('body')).toHaveAttribute('data-scene', 'playing');
  await browser.evaluate(time => {
    const slider = document.getElementById('position');
    slider.value = time;
    slider.dispatchEvent(new Event('input'));
  }, seconds);
}

test('play, pause for the notes, and replay Soft Tissue', async ({ app, screen, browser }) => {
  await app.open('/blot');
  await expect(screen.getByRole('heading', 'Soft Tissue')).toBeVisible();
  expect(await browser.evaluate(() => {
    const root = document.documentElement;
    return root.scrollWidth === innerWidth && root.scrollHeight === innerHeight;
  })).toBe(true);
  const sound = screen.getByRole('button', 'Sound');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await screen.getByRole('button', /Begin/).click();
  await expect(screen.getByRole('button', 'Pause')).toBeVisible();
  await seek(browser, 11.2);
  await expect(browser.locator('#caption.show')).toHaveText('Would you put your hand here?');
  await screen.getByRole('button', 'About').click();
  await expect(screen.getByRole('dialog')).toBeVisible();
  await expect(browser.locator('body')).toHaveAttribute('data-scene', 'paused');
  await screen.getByRole('button', 'Close').click();
  await expect(screen.getByRole('button', 'Pause')).toBeVisible();
  await seek(browser, 71.9);
  await expect(browser.locator('body')).toHaveAttribute('data-scene', 'end');
  await screen.getByRole('button', 'Replay').click();
  await expect(browser.locator('body')).toHaveAttribute('data-scene', 'playing');
  await screen.getByRole('button', 'Back to title').click();
  await expect(browser.locator('body')).toHaveAttribute('data-scene', 'cover');
  await expect(screen.getByRole('button', /Begin/)).toBeVisible();
});

test('touch changes the later score and caption for this performance', async ({ app, screen, browser }) => {
  await app.open('/blot');
  await screen.getByRole('button', /Begin/).click();
  await expect(screen.getByRole('button', 'Pause')).toBeVisible();
  await seek(browser, 50.3);
  await expect(browser.locator('#caption.show')).toHaveCount(0);
  await seek(browser, 13);
  await screen.getByRole('button', 'Touch the tissue').click();
  await seek(browser, 50.3);
  await expect(browser.locator('#caption.show')).toHaveText('I can feel you through the glass.');
  await screen.getByRole('button', 'Captions').click();
  await expect(browser.locator('#caption.show')).toHaveCount(0);
});
