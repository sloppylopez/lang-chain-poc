import * as fs from 'fs';
import * as path from 'path';

export class FolderTreeTool {
  private ignoredFolders: Set<string>;

  constructor() {
    this.ignoredFolders = new Set([
      'node_modules',
      '.git',
      'dist',
      'build',
      '.cache',
      'out',
      '.idea',
      '.vscode',
      '.DS_Store'
    ]);
  }

  public generateTree(rootDir: string): string {
    return this.buildTree(rootDir, '');
  }

  private buildTree(dirPath: string, prefix: string): string {
    let treeStructure = `${prefix}${path.basename(dirPath)}\n`;
    const items = fs.readdirSync(dirPath);

    items.forEach((item, index) => {
      const itemPath = path.join(dirPath, item);
      if (this.ignoredFolders.has(item) || !fs.lstatSync(itemPath).isDirectory()) {
        return;
      }

      const isLastItem = index === items.length - 1;
      const newPrefix = `${prefix}${isLastItem ? '└── ' : '├── '}`;

      treeStructure += this.buildTree(itemPath, `${prefix}${isLastItem ? '    ' : '│   '}`);
    });

    return treeStructure;
  }
}

// Usage example
// const tree = new FolderTreeTool();
// console.log(tree.generateTree('/path/to/your/project'));
