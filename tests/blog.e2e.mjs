import { expect } from 'e2e';
import { test } from '@e2e-dev/web';

test('open the migration article from Writing', async ({ app, screen, browser }) => {
  const title = 'Rewriting rionlyu.com in Blood';
  await app.open('/');
  await screen.getByRole('link', /Rewriting rionlyu\.com in Blood/).click();
  await expect(browser).toHaveURL('/posts/rewriting-rionlyu-in-blood');
  await expect(screen.getByRole('heading', title)).toBeVisible();
  await expect(screen.getByRole('heading', /A test with two peers/)).toBeVisible();
  expect(await browser.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('recover from a server validation error and resubmit to the test sink', async ({ app, screen, browser }) => {
  await app.open('/');
  await screen.getByRole('navigation').getByRole('link', 'Contact').click();
  await expect(browser).toHaveURL('/contact');
  const name = screen.getByLabel('Name');
  const email = screen.getByLabel('Email');
  const message = screen.getByLabel('Message');
  const send = screen.getByRole('button', 'Send');
  await name.fill('Reader & Friend');
  await email.fill('reader@example.test');
  // Whitespace passes HTML required validation, but Blood should reject it.
  await message.fill('   ');
  await send.click();
  await expect(screen.getByText('Write a short message.')).toBeVisible();
  await expect(message).toBeFocused();
  await expect(message).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveValue('Reader & Friend');
  await expect(email).toHaveValue('');
  await expect(message).toHaveValue('');
  await email.fill('reader@example.test');
  await message.fill('Local browser test only.');
  await send.click();
  await expect(screen.getByRole('heading', 'Thank you.')).toBeVisible();
  await expect(browser.locator('[data-contact-success]')).toBeFocused();
  await expect(send).toHaveCount(0);
});

test('recover from an oversized contact POST rejected before the form handler', async ({ app, screen, browser }) => {
  await app.open('/contact');
  const name = screen.getByLabel('Name');
  const email = screen.getByLabel('Email');
  const message = screen.getByLabel('Message');
  const send = screen.getByRole('button', 'Send');
  await name.fill('Reader');
  await email.fill('reader@example.test');
  await browser.evaluate(() => {
    // Bypass only the input length constraint, not HTMX or the HTTP transport.
    const field = document.querySelector('#contact-message');
    field.value = 'x'.repeat(65537);
    field.form.addEventListener('htmx:afterRequest', ({ detail: { xhr } }) => {
      field.dataset.unmarked413 = String(xhr.status === 413 && !xhr.getResponseHeader('X-Contact-Fragment'));
    }, { once: true });
  });
  await send.click();
  await expect(message).toHaveAttribute('data-unmarked413', 'true');
  expect(await browser.evaluate(() => {
    const { allowEval, allowScriptTags, includeIndicatorStyles } = window.htmx.config;
    return !allowEval && !allowScriptTags && !includeIndicatorStyles;
  })).toBe(true);
  const alert = screen.getByRole('alert');
  await expect(alert).toBeVisible();
  await expect(alert).toHaveText('That submission is too large.');
  await expect(alert).toBeFocused();
  await expect(email).toHaveValue('');
  await expect(message).toHaveValue('');
  await name.fill('Reader');
  await email.fill('reader@example.test');
  // Valid at 5,000 characters, well over 16 KiB when percent-encoded.
  await message.fill('猫'.repeat(5000));
  await send.click();
  await expect(browser.locator('[data-contact-success]')).toBeFocused();
  await expect(alert).toHaveCount(0);
});
