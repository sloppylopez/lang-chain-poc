import {z} from 'zod';
import * as fs from 'fs/promises';
import * as path from 'path';
import {DynamicStructuredTool} from '@langchain/core/tools';

// Define a static safe directory
const SAFE_DIRECTORY = path.resolve('C:\\Users\\sergi\\WebstormProjects2\\experiment');

// Function to create a file with the given code and ensure directories exist
async function createFileWithCode({
                                    code,
                                    filename,
                                  }: {
  code: string;
  filename: string;
}): Promise<string> {
  let safePath;
  try {
    // Remove any existing extension from the filename
    const baseFilename = filename.split('.').slice(0, -1).join('.') || filename;

    safePath = SAFE_DIRECTORY;

    // Create the directory recursively if it does not exist
    await fs.mkdir(safePath, {recursive: true});

    // Define the complete file path
    const filePath = path.join(safePath, `${baseFilename}`);

    // Write the file with the provided code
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
});

// Create the LangChain tool
const createFileTool = new DynamicStructuredTool({
  name: 'createFileTool',
  description: 'Creates a file with the given code at the specified path within a safe directory. If the directory does not exist, it is created.',
  schema: createFileSchema,
  func: createFileWithCode,
});

export default createFileTool;
