import { z } from 'zod';
import * as fs from 'fs';
import * as path from 'path';
import {DynamicStructuredTool} from '@langchain/core/tools';

// Define a static safe directory
const SAFE_DIRECTORY = path.resolve('C:\\Users\\sergi\\WebstormProjects2\\experiment');

// Function to generate the folder tree
async function generateFolderTree({
                                    rootDir
                                  }: {
  rootDir: string;
}): Promise<string> {
  // Resolve the directory to the safe directory
  const safePath = path.resolve(SAFE_DIRECTORY, rootDir);

  // Ensure the resolved path starts with the safe directory
  if (!safePath.startsWith(SAFE_DIRECTORY)) {
    throw new Error('Attempt to access outside of the safe directory.');
  }

  // Generate the folder tree
  return buildTree(safePath, '');
}

function buildTree(dirPath: string, prefix: string): string {
  const ignoredFolders = new Set([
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

  let treeStructure = `${prefix}${path.basename(dirPath)}\n`;
  const items = fs.readdirSync(dirPath);

  items.forEach((item, index) => {
    const itemPath = path.join(dirPath, item);
    if (ignoredFolders.has(item) || !fs.lstatSync(itemPath).isDirectory()) {
      return;
    }

    const isLastItem = index === items.length - 1;

    treeStructure += buildTree(itemPath, `${prefix}${isLastItem ? '    ' : '│   '}`);
  });

  return treeStructure;
}

// Define the schema for the input parameters
const folderTreeSchema = z.object({
  rootDir: z.string().describe('The root directory to generate the folder tree from.')
});

// Create the LangChain tool
const folderTreeTool = new DynamicStructuredTool({
  name: 'folderTreeTool',
  description: 'Generates a folder tree string from the specified root directory. To know folder structure',
  schema: folderTreeSchema,
  func: generateFolderTree,
});

export default folderTreeTool;
