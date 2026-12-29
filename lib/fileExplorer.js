const fs = require('fs');
const path = require('path');

class FileExplorer {
  constructor(rootDir) {
    this.rootDir = rootDir || process.cwd();
    this.ignoreList = new Set(['node_modules', '.git', '.DS_Store', 'dist', 'coverage']);
  }

  async getProjectMetadata() {
    const pkgPath = path.join(this.rootDir, 'package.json');
    let pkg = {};
    if (fs.existsSync(pkgPath)) {
      try {
        pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      } catch (e) {}
    }

    return {
      name: pkg.name || path.basename(this.rootDir),
      version: pkg.version || '1.0.0',
      description: pkg.description || 'Autonomous Vision Agent Workspace',
      rootDir: this.rootDir,
      scripts: Object.keys(pkg.scripts || {}),
      dependenciesCount: Object.keys(pkg.dependencies || {}).length,
      nodeVersion: process.version,
      platform: process.platform
    };
  }

  async getFileTree(dir = this.rootDir, relative = '') {
    const items = [];
    const files = await fs.promises.readdir(dir, { withFileTypes: true });

    for (const file of files) {
      if (this.ignoreList.has(file.name)) continue;

      const relPath = relative ? `${relative}/${file.name}` : file.name;
      const fullPath = path.join(dir, file.name);

      if (file.isDirectory()) {
        const children = await this.getFileTree(fullPath, relPath);
        items.push({
          name: file.name,
          path: relPath,
          type: 'directory',
          children
        });
      } else {
        const stats = await fs.promises.stat(fullPath);
        items.push({
          name: file.name,
          path: relPath,
          type: 'file',
          size: stats.size,
          updatedAt: stats.mtime.toISOString()
        });
      }
    }

    return items;
  }

  async readFileContent(relativePath) {
    const fullPath = path.resolve(this.rootDir, relativePath);
    // Prevent directory traversal attacks
    if (!fullPath.startsWith(path.resolve(this.rootDir))) {
      throw new Error('Access denied: Unauthorized directory traversal.');
    }
    if (!fs.existsSync(fullPath)) {
      throw new Error(`File not found: ${relativePath}`);
    }
    const stats = await fs.promises.stat(fullPath);
    if (stats.size > 2 * 1024 * 1024) {
      throw new Error('File exceeds preview limit of 2MB.');
    }
    return await fs.promises.readFile(fullPath, 'utf8');
  }
}

module.exports = { FileExplorer };
