import { z } from 'zod';
import path from 'path';
import { spawn } from 'node:child_process';
import { DynamicStructuredTool } from '@langchain/core/tools';
import chalk from 'chalk';

const SAFE_DIRECTORY = path.resolve('C:\\Users\\sergi\\WebstormProjects2\\experiment');

// Utility function for logging with color support
const log = (message: string, color: 'blue' | 'red' | 'green' | 'yellow' | 'magenta' | 'cyan' | 'white' = 'white') => {
  const chalkFunction = chalk[color] as unknown as (msg: string) => string;
  console.log(chalkFunction(message));
};

class CommandExecutor {
  public static async executeCommand({ command }: { command: string }): Promise<string> {
    const color = 'blue';
    log(`Executing terminal command: ${command}`, color);

    const interactiveCommands = [/npx nuxi init/]; // Detecting nuxi init as interactive

    // Check if the command requires user interaction
    if (interactiveCommands.some((regex) => regex.test(command))) {
      log('Interactive command detected. Giving control to the user...', color);
      log(`Please complete the interactive prompt and return when finished.`, color);
      return 'User interaction required. Please complete the task manually.';
    }

    const safePath = path.resolve(SAFE_DIRECTORY);
    const [cmd, ...args] = command.split(' ');
    log(`Command to execute: ${cmd} ${args.join(' ')}`, color);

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
        log(`Process error: ${error.message}`, color);
        reject(`Process error: ${error.message}`);
      });

      child.on('close', (code) => {
        if (code !== 0) {
          log(`Process exited with code ${code}, stderr: ${stderr}`, color);
          reject(`Process exited with code ${code}, stderr: ${stderr}`);
        } else {
          log(`Process exited successfully, stdout: ${stdout}`, color);
          resolve(stdout);
        }
      });
    });
  }
}

async function executeTerminalCommand({
                                        command,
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
