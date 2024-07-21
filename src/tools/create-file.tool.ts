import {z} from 'zod';
import * as fs from 'fs/promises';
import * as path from 'path';
import {DynamicStructuredTool} from '@langchain/core/tools';

// Define a static safe directory
const SAFE_DIRECTORY = path.resolve('C:\\Users\\sergi\\WebstormProjects2\\experiment');

// Function to create a file with the given code
async function createFileWithCode({
                                    code,
                                    filename,
                                    directory,
                                    extension,
                                  }: {
  code: string;
  filename: string;
  directory: string;
  extension: string;
}): Promise<string> {
  try {
    // Remove any existing extension from the filename
    const baseFilename = filename.split('.').slice(0, -1).join('.') || filename;

    // Resolve the directory to the safe directory
    let safePath = path.resolve(SAFE_DIRECTORY, directory);

    // Ensure the resolved path starts with the safe directory
    // if (!safePath.startsWith(path.resolve(SAFE_DIRECTORY))) {
      return `Error creating file: Attempt to write outside of the safe directory. ${SAFE_DIRECTORY}`;
    // }

    const filePath = path.join(safePath, `${baseFilename}.${extension}`);
    await fs.writeFile(filePath, code, 'utf8');
    return `File created at ${filePath}`;
  } catch (error: unknown) {
    if (error instanceof Error) {
      return `Error creating file: ${error.message}`;
    } else {
      return 'Error creating file: unknown error';
    }
  }
}

// Define the schema for the input parameters
const createFileSchema = z.object({
  code: z.string().describe('The code to write to the file.'),
  filename: z.string().describe('The name of the file.'),
  directory: z.string().describe('Target directory for the file. defaults to ' + SAFE_DIRECTORY),
  extension: z.string().describe('The file extension.'),
});

// Create the LangChain tool
const createFileTool = new DynamicStructuredTool({
  name: 'createFileTool',
  description: 'Creates a file with the given code at the specified path within a safe directory.',
  schema: createFileSchema,
  func: createFileWithCode,
});

export default createFileTool;
