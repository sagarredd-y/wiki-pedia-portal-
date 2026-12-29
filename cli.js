#!/usr/bin/env node
const { spawn } = require('child_process');
const path = require('path');
const { TerminalManager } = require('./lib/terminal');
const { BrowserManager } = require('./lib/browser');
const { VisionEngine } = require('./lib/vision');
const { AgentEngine } = require('./lib/agent');
const { FileExplorer } = require('./lib/fileExplorer');

const args = process.argv.slice(2);

function getArg(flag, defaultValue = null) {
  const index = args.indexOf(flag);
  if (index !== -1 && index + 1 < args.length) {
    return args[index + 1];
  }
  return defaultValue;
}

async function runCli() {
  const targetUrl = getArg('--url', 'https://en.wikipedia.org/wiki/Special:Random');
  const taskDesc = getArg('--task', 'Autonomous Wikipedia Screen Inspection & Vision OCR');
  const isHeadless = !args.includes('--no-headless');

  console.log('\x1b[36m=================================================\x1b[0m');
  console.log('\x1b[32m[Wiki-Vision Autonomous AI Agent - CLI Mode]\x1b[0m');
  console.log(`Target URL : ${targetUrl}`);
  console.log(`Task       : ${taskDesc}`);
  console.log(`Directory  : ${process.cwd()}`);
  console.log('\x1b[36m=================================================\x1b[0m\n');

  const terminalMgr = new TerminalManager(process.cwd());
  const fileExplorer = new FileExplorer(process.cwd());
  const browserMgr = new BrowserManager({ headless: isHeadless });
  const visionEngine = new VisionEngine();
  const agent = new AgentEngine({ browserMgr, visionEngine, terminalMgr, fileExplorer });

  console.log('[1/4] Inspecting local workspace and dependencies...');
  const meta = await fileExplorer.getProjectMetadata();
  console.log(`Project: ${meta.name} (Node: ${process.version})`);

  console.log('[2/4] Initializing Browser Engine...');
  await browserMgr.initialize();
  console.log(`[3/4] Navigating to ${targetUrl}...`);
  await browserMgr.navigateTo(targetUrl);

  console.log('[4/4] Executing Vision OCR and Layout Element Detection...');
  const screenshot = await browserMgr.captureScreenshot();
  const visionResult = await visionEngine.analyzeImage(screenshot.data);

  console.log('\n\x1b[32m--- VISION ANALYSIS REPORT ---\x1b[0m');
  console.log(`Recognized Words Count : ${visionResult.words.length}`);
  console.log(`Identified UI Elements : ${visionResult.elements.length}`);
  console.log(`Layout Confidence     : ${visionResult.confidence}%`);
  console.log('\nSample Extracted Text Preview:');
  console.log(visionResult.text.slice(0, 400) + '...\n');

  console.log('Sample Identified Interactive / Layout Elements:');
  visionResult.elements.slice(0, 5).forEach((el, i) => {
    console.log(`  [${i + 1}] Type: ${el.type.padEnd(10)} | BBox: [${el.bbox.x0}, ${el.bbox.y0}, ${el.bbox.x1}, ${el.bbox.y1}] | Text: "${el.text.slice(0, 40)}"`);
  });

  await browserMgr.close();
  console.log('\n\x1b[36mTo run the full visual dashboard, execute: npm start\x1b[0m\n');
  process.exit(0);
}

runCli().catch((err) => {
  console.error('\x1b[31m[CLI Fatal Error]\x1b[0m', err.message);
  process.exit(1);
});
