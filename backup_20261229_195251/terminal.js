const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

class TerminalManager {
  constructor(cwd) {
    this.cwd = cwd || process.cwd();
    this.activeProcesses = new Map();
    this.commandHistory = [];
    this.diagnosticsHistory = [];
  }

  getAvailableScripts() {
    const pkgPath = path.join(this.cwd, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        return Object.keys(pkg.scripts || {});
      } catch (err) {
        return [];
      }
    }
    return [];
  }

  execute(commandString, onData, onDiagnostic) {
    if (!commandString || typeof commandString !== 'string') return;
    const trimmed = commandString.trim();
    this.commandHistory.push({ command: trimmed, timestamp: new Date().toISOString() });

    const parts = trimmed.split(' ');
    const cmd = parts[0];
    const args = parts.slice(1);

    let fullStdout = '';
    let fullStderr = '';

    onData({
      type: 'system',
      text: `\r\n\x1b[36m$ ${trimmed}\x1b[0m\r\n`
    });

    const proc = spawn(cmd, args, {
      cwd: this.cwd,
      shell: true,
      env: { ...process.env, FORCE_COLOR: '1' }
    });

    const procId = Date.now().toString();
    this.activeProcesses.set(procId, { cmd: trimmed, process: proc });

    proc.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      fullStdout += text;
      onData({ type: 'stdout', text });
    });

    proc.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      fullStderr += text;
      onData({ type: 'stderr', text });
    });

    proc.on('close', (code) => {
      this.activeProcesses.delete(procId);
      onData({
        type: 'system',
        text: `\r\n\x1b[90m[Process exited with code ${code}]\x1b[0m\r\n`
      });

      if (code !== 0 || fullStderr.length > 0) {
        const diagnostic = this.analyzeErrors(trimmed, fullStdout, fullStderr, code);
        if (diagnostic && onDiagnostic) {
          this.diagnosticsHistory.push(diagnostic);
          onDiagnostic(diagnostic);
        }
      }
    });

    proc.on('error', (err) => {
      this.activeProcesses.delete(procId);
      const diagnostic = {
        errorType: 'SpawnError',
        command: trimmed,
        exactError: err.message,
        likelyCause: 'The command could not be spawned or executable was not found in PATH.',
        filePath: this.cwd,
        suggestedFix: `Check if '${cmd}' is installed on your system or run 'npm install' if it is a local package.`,
        requiresApproval: false
      };
      this.diagnosticsHistory.push(diagnostic);
      if (onDiagnostic) onDiagnostic(diagnostic);
    });
  }

  analyzeErrors(cmd, stdout, stderr, exitCode) {
    const combined = stderr + '\n' + stdout;
    let errorType = 'GeneralError';
    let likelyCause = 'Execution failed with non-zero exit code.';
    let filePath = this.cwd;
    let suggestedFix = 'Check command parameters and project logs.';

    if (combined.includes('MODULE_NOT_FOUND') || combined.includes('Cannot find module')) {
      errorType = 'MissingDependency';
      const match = combined.match(/Cannot find module ['"]([^'"]+)['"]/);
      const modName = match ? match[1] : 'dependency';
      likelyCause = `Node.js module '${modName}' is not installed or cannot be resolved.`;
      suggestedFix = `npm install ${modName}`;
    } else if (combined.includes('SyntaxError')) {
      errorType = 'SyntaxError';
      const fileMatch = combined.match(/([a-zA-Z0-9_\-\.\/\\]+\.js):(\d+)/);
      if (fileMatch) filePath = fileMatch[1];
      likelyCause = 'JavaScript syntax violation or unexpected token.';
      suggestedFix = `Inspect ${filePath} and correct formatting or syntax errors.`;
    } else if (combined.includes('EADDRINUSE')) {
      errorType = 'PortConflict';
      likelyCause = 'Port is already occupied by another running instance.';
      suggestedFix = 'Kill the competing process or specify an alternative PORT in environment variables.';
    } else if (combined.includes('ENOENT')) {
      errorType = 'FileNotFound';
      likelyCause = 'Target file or directory does not exist in workspace.';
      suggestedFix = 'Verify path spelling and ensure file was created before executing.';
    } else if (combined.includes('Playwright') && combined.includes('Executable doesn\'t exist')) {
      errorType = 'PlaywrightBrowserMissing';
      likelyCause = 'Playwright browser binaries have not been downloaded.';
      suggestedFix = 'npx playwright install chromium';
    }

    return {
      id: 'diag_' + Date.now(),
      timestamp: new Date().toISOString(),
      errorType,
      command: cmd,
      exitCode,
      exactError: stderr.trim() || stdout.trim().slice(-300),
      filePath,
      likelyCause,
      suggestedFix,
      requiresApproval: true
    };
  }

  getActiveProcesses() {
    const list = [];
    this.activeProcesses.forEach((val, id) => {
      list.push({ id, cmd: val.cmd });
    });
    return list;
  }
}

module.exports = { TerminalManager };
