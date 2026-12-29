let browser;
try {
  const { chromium } = await import('playwright');
  browser = await chromium.launch();
  console.log('Playwright Chromium is ready.');
} catch (error) {
  console.error('Playwright and Chromium are required for the release check. Run: npm ci && npx playwright install chromium');
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
