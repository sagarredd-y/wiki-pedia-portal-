const http = require('http');
const path = require('path');
const express = require('express');
const { Server } = require('socket.io');

const { TerminalManager } = require('./lib/terminal');
const { BrowserManager } = require('./lib/browser');
const { VisionEngine } = require('./lib/vision');
const { AgentEngine } = require('./lib/agent');
const { FileExplorer } = require('./lib/fileExplorer');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

const PORT = process.env.PORT || 3000;
const PROJECT_ROOT = path.resolve(__dirname);

// Static file serving
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// Core Subsystem Instantiation
const terminalMgr = new TerminalManager(PROJECT_ROOT);
const fileExplorer = new FileExplorer(PROJECT_ROOT);
const browserMgr = new BrowserManager();
const visionEngine = new VisionEngine();
const agentEngine = new AgentEngine({ browserMgr, visionEngine, terminalMgr, fileExplorer });

// REST API Endpoints
app.get('/api/project-info', async (req, res) => {
  try {
    const info = await fileExplorer.getProjectMetadata();
    res.json(info);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/files', async (req, res) => {
  try {
    const tree = await fileExplorer.getFileTree();
    res.json(tree);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/file-content', async (req, res) => {
  try {
    const relativePath = req.query.path;
    if (!relativePath) return res.status(400).json({ error: 'Missing path query' });
    const content = await fileExplorer.readFileContent(relativePath);
    res.json({ path: relativePath, content });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/approve-action', (req, res) => {
  const { actionId, approved, modifications } = req.body;
  const result = agentEngine.resolveApproval(actionId, approved, modifications);
  res.json({ success: true, result });
});

// WebSocket Real-Time Channel
io.on('connection', (socket) => {
  console.log(`[Socket] Client connected: ${socket.id}`);

  // Transmit initial environment state
  (async () => {
    const meta = await fileExplorer.getProjectMetadata();
    socket.emit('state:init', {
      meta,
      browserStatus: browserMgr.getStatus(),
      agentStatus: agentEngine.getStatus(),
      availableScripts: terminalMgr.getAvailableScripts()
    });
  })();

  // Terminal Command Execution
  socket.on('terminal:exec', async (data) => {
    const { command } = data;
    terminalMgr.execute(command, (chunk) => {
      socket.emit('terminal:data', chunk);
    }, (diagnostic) => {
      socket.emit('terminal:diagnostic', diagnostic);
    });
  });

  // Browser Control
  socket.on('browser:navigate', async (data) => {
    const { url } = data;
    socket.emit('agent:log', { level: 'info', message: `Navigating browser to: ${url}` });
    try {
      const navResult = await browserMgr.navigateTo(url);
      socket.emit('browser:update', navResult);
    } catch (err) {
      socket.emit('browser:error', { error: err.message });
    }
  });

  socket.on('browser:screenshot', async () => {
    try {
      const shot = await browserMgr.captureScreenshot();
      socket.emit('browser:screenshot', shot);
    } catch (err) {
      socket.emit('browser:error', { error: err.message });
    }
  });

  socket.on('browser:run-ocr', async (data) => {
    try {
      socket.emit('agent:log', { level: 'info', message: 'Running local OCR and visual layout recognition...' });
      const screenshotBase64 = data && data.image ? data.image : (await browserMgr.captureScreenshot()).data;
      const ocrResult = await visionEngine.analyzeImage(screenshotBase64);
      socket.emit('vision:result', ocrResult);
    } catch (err) {
      socket.emit('agent:log', { level: 'error', message: `Vision failed: ${err.message}` });
    }
  });

  // Autonomous Agent Workflow
  socket.on('agent:start-mission', async (mission) => {
    agentEngine.runMission(mission, {
      onLog: (log) => io.emit('agent:log', log),
      onStatusChange: (status) => io.emit('agent:status', status),
      onBrowserUpdate: (data) => io.emit('browser:update', data),
      onVisionUpdate: (data) => io.emit('vision:result', data),
      onApprovalRequired: (approval) => io.emit('agent:approval-request', approval)
    });
  });

  socket.on('agent:stop-mission', () => {
    agentEngine.stopMission();
    io.emit('agent:log', { level: 'warn', message: 'Mission stopped by operator.' });
  });

  socket.on('disconnect', () => {
    console.log(`[Socket] Client disconnected: ${socket.id}`);
  });
});

// Start Server
server.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(` Wikipedia Vision AI Agent Dashboard`);
  console.log(` Project Directory : ${PROJECT_ROOT}`);
  console.log(` Dashboard URL     : http://localhost:${PORT}`);
  console.log(` Status            : Online & Ready`);
  console.log(`====================================================`);
});

