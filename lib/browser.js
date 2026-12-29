let playwright;
try {
  playwright = require('playwright');
} catch (e) {
  playwright = null;
}

class BrowserManager {
  constructor(options = {}) {
    this.headless = options.headless !== undefined ? options.headless : true;
    this.browser = null;
    this.context = null;
    this.page = null;
    this.currentUrl = 'https://en.wikipedia.org/wiki/Main_Page';
    this.consoleLogs = [];
    this.networkErrors = [];
    this.isSimulated = false;
    this.status = 'idle'; // 'idle' | 'running' | 'navigating' | 'error'
  }

  async initialize() {
    if (this.page) return;
    this.status = 'running';
    if (playwright) {
      try {
        this.browser = await playwright.chromium.launch({
          headless: this.headless,
          args: ['--no-sandbox', '--disable-setuid-sandbox']
        });
        this.context = await this.browser.newContext({
          viewport: { width: 1280, height: 800 },
          userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 WikipediaVisionAgent/2.0'
        });
        this.page = await this.context.newPage();
        this.attachListeners(this.page);
        return;
      } catch (err) {
        console.warn('[BrowserManager] Playwright native launch failed, enabling local fallback rendering simulator:', err.message);
      }
    }
    this.isSimulated = true;
  }

  attachListeners(page) {
    page.on('console', (msg) => {
      this.consoleLogs.push({
        type: msg.type(),
        text: msg.text(),
        location: msg.location(),
        time: new Date().toISOString()
      });
      if (this.consoleLogs.length > 100) this.consoleLogs.shift();
    });

    page.on('requestfailed', (req) => {
      this.networkErrors.push({
        url: req.url(),
        failure: req.failure() ? req.failure().errorText : 'Unknown network failure',
        time: new Date().toISOString()
      });
      if (this.networkErrors.length > 50) this.networkErrors.shift();
    });
  }

  async navigateTo(url) {
    await this.initialize();
    this.status = 'navigating';
    this.currentUrl = url;

    if (!this.isSimulated && this.page) {
      try {
        const response = await this.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
        this.status = 'idle';
        const pageTitle = await this.page.title();
        const screenshotObj = await this.captureScreenshot();
        const links = await this.page.$$eval('a[href]', (elements) => elements.slice(0, 20).map(e => ({ text: e.innerText.trim(), href: e.href })));
        return {
          url,
          title: pageTitle,
          status: response ? response.status() : 200,
          screenshot: screenshotObj.data,
          links,
          simulated: false
        };
      } catch (err) {
        this.status = 'error';
        throw err;
      }
    } else {
      // Fallback simulated Wikipedia / Web View
      this.status = 'idle';
      const screenshotObj = await this.captureScreenshot();
      return {
        url,
        title: 'Wikipedia Fallback View',
        status: 200,
        screenshot: screenshotObj.data,
        links: [
          { text: 'Artificial Intelligence', href: 'https://en.wikipedia.org/wiki/Artificial_intelligence' },
          { text: 'Computer Vision', href: 'https://en.wikipedia.org/wiki/Computer_vision' },
          { text: 'Optical Character Recognition', href: 'https://en.wikipedia.org/wiki/Optical_character_recognition' }
        ],
        simulated: true
      };
    }
  }

  async captureScreenshot() {
    if (!this.isSimulated && this.page) {
      try {
        const buffer = await this.page.screenshot({ type: 'png', fullPage: false });
        return {
          data: `data:image/png;base64,${buffer.toString('base64')}`,
          width: 1280,
          height: 800,
          timestamp: new Date().toISOString()
        };
      } catch (err) {
        console.error('[BrowserManager] Capture screenshot error:', err.message);
      }
    }

    // High quality synthesized SVG rendering fallback
    const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800" viewBox="0 0 1280 800">
      <defs>
        <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0f172a" />
          <stop offset="100%" stop-color="#1e293b" />
        </linearGradient>
        <linearGradient id="cardGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#334155" />
          <stop offset="100%" stop-color="#1e293b" />
        </linearGradient>
      </defs>
      <rect width="1280" height="800" fill="url(#bgGrad)"/>
      <!-- Wikipedia Top Bar -->
      <rect x="0" y="0" width="1280" height="60" fill="#1e293b" stroke="#475569" stroke-width="1"/>
      <text x="30" y="38" fill="#38bdf8" font-family="system-ui, sans-serif" font-size="20" font-weight="bold">WIKIPEDIA - THE FREE ENCYCLOPEDIA</text>
      <rect x="800" y="15" width="400" height="32" rx="6" fill="#0f172a" stroke="#64748b" stroke-width="1"/>
      <text x="820" y="36" fill="#94a3b8" font-family="system-ui, sans-serif" font-size="14">Search Wikipedia Articles...</text>
      
      <!-- Article Container -->
      <rect x="60" y="100" width="800" height="640" rx="10" fill="url(#cardGrad)" stroke="#475569" stroke-width="1"/>
      <text x="90" y="150" fill="#f8fafc" font-family="system-ui, sans-serif" font-size="28" font-weight="bold">Autonomous Vision Agents &amp; Neural OCR</text>
      <text x="90" y="190" fill="#94a3b8" font-family="system-ui, sans-serif" font-size="14">From Wikipedia, the free encyclopedia</text>
      
      <line x1="90" y1="210" x2="830" y2="210" stroke="#475569" stroke-width="1"/>
      
      <text x="90" y="250" fill="#e2e8f0" font-family="system-ui, sans-serif" font-size="16">
        An autonomous vision agent integrates visual perception, optical character
      </text>
      <text x="90" y="280" fill="#e2e8f0" font-family="system-ui, sans-serif" font-size="16">
        recognition (OCR), and browser interaction primitives to explore knowledge
      </text>
      <text x="90" y="310" fill="#e2e8f0" font-family="system-ui, sans-serif" font-size="16">
        repositories, verify hyperlinks, and diagnose digital layout integrity.
      </text>
      
      <!-- Visual Diagram Element -->
      <rect x="90" y="360" width="740" height="200" rx="8" fill="#0f172a" stroke="#06b6d4" stroke-dasharray="4" stroke-width="1"/>
      <text x="110" y="395" fill="#38bdf8" font-family="system-ui, sans-serif" font-size="16" font-weight="bold">[DIAGRAM] Local Vision Processing Pipeline</text>
      <rect x="130" y="430" width="140" height="80" rx="6" fill="#1e293b" stroke="#64748b"/>
      <text x="150" y="475" fill="#f8fafc" font-family="sans-serif" font-size="14">Browser DOM</text>
      <text x="295" y="475" fill="#38bdf8" font-size="24">➔</text>
      <rect x="340" y="430" width="140" height="80" rx="6" fill="#1e293b" stroke="#64748b"/>
      <text x="365" y="475" fill="#f8fafc" font-family="sans-serif" font-size="14">Local OCR</text>
      <text x="505" y="475" fill="#38bdf8" font-size="24">➔</text>
      <rect x="550" y="430" width="160" height="80" rx="6" fill="#1e293b" stroke="#0ea5e9"/>
      <text x="570" y="475" fill="#38bdf8" font-family="sans-serif" font-size="14">UI Elements Map</text>

      <!-- Interactive Links Section -->
      <rect x="90" y="600" width="200" height="44" rx="6" fill="#2563eb"/>
      <text x="120" y="628" fill="#ffffff" font-family="sans-serif" font-size="14" font-weight="bold">Explore References</text>

      <!-- Sidebar Infobox -->
      <rect x="890" y="100" width="330" height="420" rx="10" fill="#1e293b" stroke="#475569" stroke-width="1"/>
      <rect x="890" y="100" width="330" height="40" rx="10" fill="#334155"/>
      <text x="960" y="126" fill="#f8fafc" font-family="sans-serif" font-size="16" font-weight="bold">Vision Agent Summary</text>
      <text x="915" y="170" fill="#94a3b8" font-family="sans-serif" font-size="13">Domain: Autonomous Navigation</text>
      <text x="915" y="200" fill="#94a3b8" font-family="sans-serif" font-size="13">OCR Engine: Tesseract Pure Local</text>
      <text x="915" y="230" fill="#94a3b8" font-family="sans-serif" font-size="13">Active Target: Wikipedia Online</text>
      <text x="915" y="260" fill="#94a3b8" font-family="sans-serif" font-size="13">Safety Lock: Forms &amp; Modals Protected</text>
    </svg>
    `;

    const base64Svg = Buffer.from(svg).toString('base64');
    return {
      data: `data:image/svg+xml;base64,${base64Svg}`,
      width: 1280,
      height: 800,
      timestamp: new Date().toISOString()
    };
  }

  getStatus() {
    return {
      status: this.status,
      currentUrl: this.currentUrl,
      isSimulated: this.isSimulated,
      consoleErrorCount: this.consoleLogs.filter(l => l.type === 'error').length,
      networkErrorCount: this.networkErrors.length
    };
  }

  async close() {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
      this.page = null;
    }
    this.status = 'idle';
  }
}

module.exports = { BrowserManager };
