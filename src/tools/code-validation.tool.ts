import { z } from 'zod';
import path from 'path';
import { exec } from 'node:child_process';
import { promisify } from 'util';
import { DynamicStructuredTool } from '@langchain/core/tools';
import * as fs from 'node:fs/promises';  // Use the promises API

const execAsync = promisify(exec);
const SAFE_DIRECTORY = path.resolve('C:\\Users\\sergi\\WebstormProjects2\\experiment');

async function validateJavaScriptCode({ code }: { code: string }): Promise<string> {
  const tempFilePath = path.join(SAFE_DIRECTORY, 'tempCode.js');

  // Save the code to a temporary file for linting
  await fs.writeFile(tempFilePath, code, 'utf8');

  try {
    // Run ESLint on the temporary file
    const { stdout, stderr } = await execAsync(`eslint ${tempFilePath}`, {
      cwd: SAFE_DIRECTORY,
      shell: "true",
    });

    if (stderr) {
      // If there's an error output, throw it
      throw new Error(stderr);
    }

    if (stdout.includes('error')) {
      // If ESLint reports any errors, throw them
      throw new Error(stdout);
    }

    return 'Code validation successful!';
  } catch (error) {
    return `Code validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`;
  } finally {
    // Clean up the temporary file
    await fs.unlink(tempFilePath);
  }
}

const validateJavaScriptCodeSchema = z.object({
  code: z.string().describe('The JavaScript code to validate.'),
});

const validateJavaScriptCodeTool = new DynamicStructuredTool({
  name: 'validateJavaScriptCodeTool',
  description: 'Validates JavaScript code using ESLint to ensure it is syntactically correct and adheres to coding standards.',
  schema: validateJavaScriptCodeSchema,
  func: validateJavaScriptCode,
});

export default validateJavaScriptCodeTool;
