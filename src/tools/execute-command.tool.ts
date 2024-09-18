import { z } from 'zod';
import path from 'path';
import { spawn } from 'node:child_process';
import { DynamicStructuredTool } from '@langchain/core/tools';

const SAFE_DIRECTORY = path.resolve('C:\\Users\\sergi\\WebstormProjects2\\experiment');

class CommandExecutor {
  public static async executeCommand({ command }: { command: string }): Promise<string> {
    console.log('Executing terminal command:', command);

    const interactiveCommands = [/npx nuxi init/]; // Detecting nuxi init as interactive

    // Check if the command requires user interaction
    if (interactiveCommands.some((regex) => regex.test(command))) {
      console.log('Interactive command detected. Giving control to the user...');
      console.log(`Please complete the interactive prompt and return when finished.`);
      return 'User interaction required. Please complete the task manually.';
    }

    const safePath = path.resolve(SAFE_DIRECTORY);
    const [cmd, ...args] = command.split(' ');
    console.log('Command to execute:', cmd, args);

    return new Promise<string>((resolve, reject) => {
      const child = spawn(cmd, args, { cwd: safePath, shell: true });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('error', (error) => {
        console.log(`Process error: ${error.message}`);
        reject(`Process error: ${error.message}`);
      });

      child.on('close', (code) => {
        if (code !== 0) {
          console.log(`Process exited with code ${code}, stderr: ${stderr}`);
          reject(`Process exited with code ${code}, stderr: ${stderr}`);
        } else {
          console.log(`Process exited successfully, stdout: ${stdout}`);
          resolve(stdout);
        }
      });
    });
  }
}

async function executeTerminalCommand({
                                        command
                                      }: {
  command: string;
}): Promise<string> {
  return CommandExecutor.executeCommand({ command });
}

const executeCommandSchema = z.object({
  command: z.string().describe('The terminal command to execute.'),
});

const executeCommandTool = new DynamicStructuredTool({
  name: 'executeCommandTool',
  description: 'Executes a terminal command within a specified safe directory.' + SAFE_DIRECTORY,
  schema: executeCommandSchema,
  func: executeTerminalCommand,
});

export default executeCommandTool;
