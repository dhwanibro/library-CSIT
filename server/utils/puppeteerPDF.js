const puppeteer = require('puppeteer');

/**
 * Generate PDF from the live dashboard using Puppeteer
 * This captures the actual rendered page as it appears in the browser
 */
async function generateDashboardPDF(dashboardUrl, outputPath, authToken = null) {
  let browser;
  try {
    console.log('[Puppeteer] Launching browser...');
    browser = await puppeteer.launch({
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu'
      ]
    });

    const page = await browser.newPage();
    
    // Set viewport for consistent rendering
    await page.setViewport({
      width: 1920,
      height: 1080,
      deviceScaleFactor: 2
    });

    console.log('[Puppeteer] Navigating to dashboard:', dashboardUrl);
    
    // First navigate to the base URL to set localStorage
    await page.goto(dashboardUrl.split('?')[0], { waitUntil: 'domcontentloaded' });
    
    // Set authentication token in localStorage
    if (authToken) {
      await page.evaluate((token) => {
        localStorage.setItem('token', token);
      }, authToken);
      console.log('[Puppeteer] Auth token set in localStorage');
    }
    
    // Now navigate to the full dashboard URL with filters
    const response = await page.goto(dashboardUrl, {
      waitUntil: 'networkidle0',
      timeout: 30000
    });
    
    console.log('[Puppeteer] Page loaded with status:', response.status());
    
    // Check if we got a 404 or other error
    if (response.status() === 404) {
      const pageContent = await page.content();
      console.log('[Puppeteer] Got 404, page title:', await page.title());
      throw new Error(`Dashboard page not found (404). URL: ${dashboardUrl}`);
    }

    // Wait for charts to render
    console.log('[Puppeteer] Waiting for content to load...');
    await page.waitForSelector('[class*="recharts-wrapper"]', { timeout: 10000 }).catch(() => {
      console.log('[Puppeteer] No recharts found, continuing...');
    });

    // Give extra time for all charts to finish rendering
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Hide elements we don't want in PDF
    await page.evaluate(() => {
      // Hide filters card
      const filterCard = document.querySelector('.no-print');
      if (filterCard) filterCard.style.display = 'none';
      
      // Hide navigation
      const nav = document.querySelector('nav');
      if (nav) nav.style.display = 'none';
      
      // Hide all buttons
      const buttons = document.querySelectorAll('button');
      buttons.forEach(btn => btn.style.display = 'none');
      
      // Hide menu
      const menu = document.querySelector('[role="menu"]');
      if (menu) menu.style.display = 'none';
    });

    console.log('[Puppeteer] Generating PDF...');
    
    // Generate PDF
    await page.pdf({
      path: outputPath,
      format: 'A4',
      printBackground: true,
      margin: {
        top: '20mm',
        right: '15mm',
        bottom: '20mm',
        left: '15mm'
      }
    });

    console.log('[Puppeteer] PDF generated successfully:', outputPath);
    
    await browser.close();
    return { success: true, path: outputPath };
    
  } catch (error) {
    console.error('[Puppeteer] Error generating PDF:', error);
    if (browser) await browser.close();
    throw error;
  }
}

module.exports = { generateDashboardPDF };
