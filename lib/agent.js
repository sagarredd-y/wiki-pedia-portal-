class AgentEngine {
  constructor({ browserMgr, visionEngine, terminalMgr, fileExplorer }) {
    this.browserMgr = browserMgr;
    this.visionEngine = visionEngine;
    this.terminalMgr = terminalMgr;
    this.fileExplorer = fileExplorer;
    this.state = 'idle'; // 'idle' | 'planning' | 'executing' | 'waiting_approval' | 'paused'
    this.pendingApprovals = new Map();
    this.logs = [];
    this.currentMission = null;
  }

  getStatus() {
    return {
      state: this.state,
      mission: this.currentMission,
      pendingApprovalCount: this.pendingApprovals.size,
      logCount: this.logs.length
    };
  }

  async runMission(mission, callbacks = {}) {
    const { onLog, onStatusChange, onBrowserUpdate, onVisionUpdate, onApprovalRequired } = callbacks;
    this.state = 'executing';
    this.currentMission = mission;

    const log = (level, message, meta = null) => {
      const item = { time: new Date().toISOString(), level, message, meta };
      this.logs.push(item);
      if (onLog) onLog(item);
    };

    const setStatus = (st) => {
      this.state = st;
      if (onStatusChange) onStatusChange({ state: st, mission: this.currentMission });
    };

    log('info', `Initializing Mission: "${mission.name || 'Wikipedia Exploration'}"`);
    setStatus('planning');

    // Step 1: Workspace Check & package.json validation
    log('info', 'Agent Action 1: Reading workspace package.json and project health...');
    const meta = await this.fileExplorer.getProjectMetadata();
    log('info', `Verified workspace: ${meta.name} (${meta.dependenciesCount} dependencies, ${meta.scripts.length} scripts)`);

    // Step 2: Target URL verification
    const targetUrl = mission.targetUrl || 'https://en.wikipedia.org/wiki/Artificial_intelligence';
    log('info', `Agent Action 2: Launching Playwright browser instance targeting ${targetUrl}`);
    setStatus('executing');

    try {
      const navResult = await this.browserMgr.navigateTo(targetUrl);
      if (onBrowserUpdate) onBrowserUpdate(navResult);
      log('info', `Browser successfully loaded page: "${navResult.title}" (HTTP ${navResult.status})`);

      // Step 3: Screen Vision Capture
      log('info', 'Agent Action 3: Capturing high-resolution viewport for local vision parsing...');
      const screenshot = await this.browserMgr.captureScreenshot();

      // Step 4: Local OCR & Visual Layout Analysis
      log('info', 'Agent Action 4: Running local Tesseract OCR & layout element contour recognition...');
      const visionResult = await this.visionEngine.analyzeImage(screenshot.data);
      if (onVisionUpdate) onVisionUpdate(visionResult);
      log('info', `Vision Engine recognized ${visionResult.words.length} words and identified ${visionResult.elements.length} visual regions.`);

      // Step 5: Check safety guardrails (Human-in-the-loop requirement)
      const detectedInteractive = visionResult.elements.filter(e => e.type === 'button' || e.type === 'form');
      if (detectedInteractive.length > 0) {
        const approvalId = 'apprv_' + Date.now();
        const approvalData = {
          id: approvalId,
          type: 'EXECUTE_INTERACTIVE_ACTION',
          description: `Autonomous agent detected ${detectedInteractive.length} interactive elements. Operator confirmation is required before interaction.`,
          elements: detectedInteractive,
          timestamp: new Date().toISOString()
        };

        this.pendingApprovals.set(approvalId, approvalData);
        setStatus('waiting_approval');
        log('warn', `Safety Trigger: Awaiting operator approval for interaction [ID: ${approvalId}].`);
        if (onApprovalRequired) onApprovalRequired(approvalData);
      } else {
        log('info', 'Agent Action 5: Mission completed without requiring interactive authorization.');
        setStatus('idle');
      }
    } catch (err) {
      log('error', `Agent execution error: ${err.message}`);
      setStatus('idle');
    }
  }

  resolveApproval(actionId, approved, modifications = null) {
    if (!this.pendingApprovals.has(actionId)) {
      return { error: 'Approval request not found or expired.' };
    }
    const item = this.pendingApprovals.get(actionId);
    this.pendingApprovals.delete(actionId);
    this.state = 'idle';
    return {
      actionId,
      approved,
      originalRequest: item,
      modifications,
      timestamp: new Date().toISOString()
    };
  }

  stopMission() {
    this.state = 'idle';
    this.currentMission = null;
  }
}

module.exports = { AgentEngine };
