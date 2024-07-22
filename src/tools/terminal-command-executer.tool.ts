import {DynamicStructuredTool} from '@langchain/core/tools';
import {z} from 'zod';
import CommandExecutor from './execute-command.tool';

const terminalCommandExecuterTool = new DynamicStructuredTool({
  name: 'terminalCommandExecutor',
  description: 'Executes terminal commands in a safe directory.',
  schema: z.object({
    command: z.string().describe('The terminal command to execute.'),
  }),
  func: async ({ command }: { command: string }) => {
    try {
      return await CommandExecutor.executeCommand({ command });
    } catch (error: unknown) {
      if (error instanceof Error) {
        return `Error executing terminal command: ${error.message}`;
      } else {
        return 'Error executing terminal command: unknown error';
      }
    }
  },
});
export default terminalCommandExecuterTool;