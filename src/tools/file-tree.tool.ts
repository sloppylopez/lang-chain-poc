import * as fs from 'fs';
import * as path from 'path';

export class FileTreeTool {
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
      if (this.ignoredFolders.has(item)) {
        return;
      }

      const isLastItem = index === items.length - 1;
      const newPrefix = `${prefix}${isLastItem ? '└── ' : '├── '}`;

      if (fs.lstatSync(itemPath).isDirectory()) {
        treeStructure += this.buildTree(itemPath, `${prefix}${isLastItem ? '    ' : '│   '}`);
      } else {
        treeStructure += `${newPrefix}${item}\n`;
      }
    });

    return treeStructure;
  }
}

// Usage example
// const tree = new DirectoryTree();
// console.log(tree.generateTree('/path/to/your/project'));
