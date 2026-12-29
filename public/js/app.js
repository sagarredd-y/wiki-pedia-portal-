/* Wikipedia Vision AI Agent - Frontend Dashboard Controller */
(function () {
  const socket = io();

  // Elements Cache
  const elProjectPath = document.getElementById('projectPathLabel');
  const elMissionState = document.getElementById('missionStateText');
  const elScriptsList = document.getElementById('scriptsList');
  const elFileTree = document.getElementById('fileTreeContainer');
  const elActiveFile = document.getElementById('activeFileLabel');
  const elFileContent = document.getElementById('fileCodeContent');
  const elBrowserUrl = document.getElementById('browserUrlInput');
  const elBrowserImg = document.getElementById('browserImage');
  const elVisionCanvas = document.getElementById('visionCanvas');
  const elHudElements = document.getElementById('hudElementsFound');
  const elHudConfidence = document.getElementById('hudConfidence');
  const elTerminalOutput = document.getElementById('terminalOutput');
  const elTerminalInput = document.getElementById('terminalInput');
  const elProcCount = document.getElementById('procCountBadge');
  const elAgentLogs = document.getElementById('agentLogList');
  const elApprovalBanner = document.getElementById('approvalBanner');
  const elApprovalText = document.getElementById('approvalText');
  const elDiagnosticBox = document.getElementById('diagnosticBox');
  const elDiagCause = document.getElementById('diagCause');
  const elDiagFix = document.getElementById('diagFix');
  const elToggleOverlay = document.getElementById('toggleOverlay');

  // State
  let showVisionOverlay = true;
  let currentVisionData = null;
  let currentApprovalId = null;
  let lastDiagnostic = null;

  // Socket Connections
  socket.on('connect', () => {
    appendTermLine('\x1b[32m[System connected to local agent daemon]\x1b[0m');
  });

  socket.on('state:init', (data) => {
    if (data.meta) {
      elProjectPath.textContent = `${data.meta.name} | ${data.meta.rootDir}`;
      renderScripts(data.availableScripts || []);
    }
    fetchFileTree();
  });

  socket.on('agent:status', (status) => {
    elMissionState.textContent = status.state.toUpperCase();
    elMissionState.className = `status-${status.state}`;
  });

  socket.on('agent:log', (log) => {
    appendAgentLog(log);
  });

  socket.on('terminal:data', (data) => {
    appendTermLine(data.text);
  });

  socket.on('terminal:diagnostic', (diagnostic) => {
    lastDiagnostic = diagnostic;
    elDiagnosticBox.style.display = 'block';
    elDiagCause.textContent = `${diagnostic.errorType}: ${diagnostic.likelyCause}`;
    elDiagFix.textContent = `Fix: ${diagnostic.suggestedFix}`;
    appendTermLine(`\r\n\x1b[31m[DIAGNOSTIC DETECTED]\x1b[0m ${diagnostic.likelyCause}`);
  });

  socket.on('browser:update', (data) => {
    if (data.screenshot) {
      elBrowserImg.src = data.screenshot;
      elBrowserImg.onload = () => redrawVisionCanvas();
    }
    if (data.url) elBrowserUrl.value = data.url;
  });

  socket.on('browser:screenshot', (shot) => {
    elBrowserImg.src = shot.data;
    elBrowserImg.onload = () => redrawVisionCanvas();
  });

  socket.on('vision:result', (result) => {
    currentVisionData = result;
    elHudElements.textContent = `Elements: ${result.elements.length}`;
    elHudConfidence.textContent = `Vision Confidence: ${result.confidence}%`;
    redrawVisionCanvas();
    appendTermLine(`\x1b[36m[Vision Engine]\x1b[0m Analyzed ${result.words.length} text fragments, detected ${result.elements.length} layout primitives.`);
  });

  socket.on('agent:approval-request', (approval) => {
    currentApprovalId = approval.id;
    elApprovalBanner.style.display = 'flex';
    elApprovalText.textContent = approval.description;
  });

  // Terminal Operations
  function appendTermLine(rawText) {
    if (!rawText) return;
    const span = document.createElement('span');
    // Minimal ANSI escape color simulation for clean display
    let formatted = rawText
      .replace(/\x1b\[31m/g, '<span style="color:#f43f5e;">')
      .replace(/\x1b\[32m/g, '<span style="color:#10b981;">')
      .replace(/\x1b\[36m/g, '<span style="color:#38bdf8;">')
      .replace(/\x1b\[90m/g, '<span style="color:#64748b;">')
      .replace(/\x1b\[0m/g, '</span>');
    span.innerHTML = formatted;
    elTerminalOutput.appendChild(span);
    elTerminalOutput.scrollTop = elTerminalOutput.scrollHeight;
  }

  elTerminalInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const cmd = elTerminalInput.value.trim();
      if (!cmd) return;
      elTerminalInput.value = '';
      socket.emit('terminal:exec', { command: cmd });
    }
  });

  document.getElementById('btnClearTerm').addEventListener('click', () => {
    elTerminalOutput.innerHTML = '';
  });

  // Scripts Rendering
  function renderScripts(scripts) {
    elScriptsList.innerHTML = '';
    if (scripts.length === 0) {
      elScriptsList.innerHTML = '<span class="text-dim">No scripts found</span>';
      return;
    }
    scripts.forEach(script => {
      const tag = document.createElement('span');
      tag.className = 'script-tag';
      tag.textContent = `npm run ${script}`;
      tag.addEventListener('click', () => {
        socket.emit('terminal:exec', { command: `npm run ${script}` });
      });
      elScriptsList.appendChild(tag);
    });
  }

  // File Explorer Operations
  async function fetchFileTree() {
    try {
      const res = await fetch('/api/files');
      const tree = await res.json();
      renderFileTree(tree, elFileTree);
    } catch (err) {
      elFileTree.innerHTML = `<span class="text-danger">Failed to load files: ${err.message}</span>`;
    }
  }

  function renderFileTree(items, container) {
    container.innerHTML = '';
    items.forEach(item => {
      const row = document.createElement('div');
      row.className = `tree-item ${item.type === 'directory' ? 'tree-dir' : 'tree-file'}`;
      row.innerHTML = item.type === 'directory'
        ? `📁 <strong>${item.name}</strong>`
        : `📄 ${item.name}`;

      if (item.type === 'file') {
        row.addEventListener('click', () => viewFile(item.path));
      }
      container.appendChild(row);

      if (item.children && item.children.length > 0) {
        const subWrap = document.createElement('div');
        subWrap.style.paddingLeft = '14px';
        renderFileTree(item.children, subWrap);
        container.appendChild(subWrap);
      }
    });
  }

  async function viewFile(filePath) {
    try {
      elActiveFile.textContent = filePath;
      const res = await fetch(`/api/file-content?path=${encodeURIComponent(filePath)}`);
      const data = await res.json();
      elFileContent.textContent = data.content || '// Empty file';
    } catch (err) {
      elFileContent.textContent = `// Error loading file: ${err.message}`;
    }
  }

  document.getElementById('btnRefreshFiles').addEventListener('click', fetchFileTree);

  // Vision Canvas Redraw
  function redrawVisionCanvas() {
    if (!elBrowserImg.naturalWidth) return;
    const rect = elBrowserImg.getBoundingClientRect();
    elVisionCanvas.width = rect.width;
    elVisionCanvas.height = rect.height;

    const ctx = elVisionCanvas.getContext('2d');
    ctx.clearRect(0, 0, elVisionCanvas.width, elVisionCanvas.height);

    if (!showVisionOverlay || !currentVisionData || !currentVisionData.elements) return;

    const scaleX = rect.width / 1280;
    const scaleY = rect.height / 800;

    currentVisionData.elements.forEach(el => {
      const x = el.bbox.x0 * scaleX;
      const y = el.bbox.y0 * scaleY;
      const w = (el.bbox.x1 - el.bbox.x0) * scaleX;
      const h = (el.bbox.y1 - el.bbox.y0) * scaleY;

      let strokeColor = '#38bdf8'; // cyan
      if (el.type === 'button') strokeColor = '#10b981'; // emerald
      if (el.type === 'heading') strokeColor = '#f59e0b'; // amber
      if (el.type === 'infobox') strokeColor = '#818cf8'; // indigo

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);

      // Label Tag
      ctx.fillStyle = strokeColor;
      ctx.fillRect(x, Math.max(0, y - 18), Math.min(w, 160), 18);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(`${el.type.toUpperCase()}: ${el.confidence}%`, x + 4, Math.max(12, y - 5));
    });
  }

  window.addEventListener('resize', redrawVisionCanvas);

  // Controls & Action Triggers
  elToggleOverlay.addEventListener('click', () => {
    showVisionOverlay = !showVisionOverlay;
    elToggleOverlay.classList.toggle('active', showVisionOverlay);
    redrawVisionCanvas();
  });

  document.getElementById('btnGoUrl').addEventListener('click', () => {
    const url = elBrowserUrl.value.trim();
    if (url) socket.emit('browser:navigate', { url });
  });

  document.getElementById('btnTriggerOcr').addEventListener('click', () => {
    socket.emit('browser:run-ocr', {});
  });

  document.getElementById('btnQuickScan').addEventListener('click', () => {
    const target = elBrowserUrl.value.trim() || 'https://en.wikipedia.org/wiki/Artificial_intelligence';
    socket.emit('agent:start-mission', {
      name: 'Wikipedia Knowledge & Visual Layout Extraction',
      targetUrl: target
    });
  });

  // Human-in-the-loop Approvals
  document.getElementById('btnAcceptApproval').addEventListener('click', async () => {
    if (!currentApprovalId) return;
    await fetch('/api/approve-action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actionId: currentApprovalId, approved: true })
    });
    elApprovalBanner.style.display = 'none';
    currentApprovalId = null;
    appendTermLine('\x1b[32m[Operator APPROVED pending autonomous action]\x1b[0m');
  });

  document.getElementById('btnRejectApproval').addEventListener('click', async () => {
    if (!currentApprovalId) return;
    await fetch('/api/approve-action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actionId: currentApprovalId, approved: false })
    });
    elApprovalBanner.style.display = 'none';
    currentApprovalId = null;
    appendTermLine('\x1b[31m[Operator REJECTED pending autonomous action]\x1b[0m');
  });

  // Diagnostics Fix Handlers
  document.getElementById('btnCloseDiag').addEventListener('click', () => {
    elDiagnosticBox.style.display = 'none';
  });

  document.getElementById('btnApplyDiagFix').addEventListener('click', () => {
    if (lastDiagnostic && lastDiagnostic.suggestedFix) {
      socket.emit('terminal:exec', { command: lastDiagnostic.suggestedFix });
      elDiagnosticBox.style.display = 'none';
    }
  });

  function appendAgentLog(log) {
    const row = document.createElement('div');
    row.className = `log-entry log-${log.level}`;
    const timeStr = new Date(log.time).toLocaleTimeString();
    row.innerHTML = `<span class="log-time">[${timeStr}]</span> <span class="log-msg">${log.message}</span>`;
    elAgentLogs.appendChild(row);
    elAgentLogs.scrollTop = elAgentLogs.scrollHeight;
  }

  // Initial trigger for immediate dashboard visual
  setTimeout(() => {
    socket.emit('browser:screenshot');
    socket.emit('browser:run-ocr', {});
  }, 600);
})();
