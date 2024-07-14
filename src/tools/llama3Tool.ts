import { z } from 'zod';
import { tool } from '@langchain/core/tools';
import { callLlama3 } from '../clients/llama3Client';

const llama3ToolSchema = z.object({
  input: z.string(),
});

export const llama3Tool = tool(
  async (input): Promise<string> => {
    const payload = {
      model: 'llama3',
      prompt: input.input,
    };

    try {
      return await callLlama3('http://localhost:11434/api/generate', payload) as string;
    } catch (error) {
      console.error('Error in Llama3Tool:', error);
      throw error;
    }
  },
  {
    name: 'llama3Tool',
    description: 'Calls the Llama3 model with the provided input prompt',
    schema: llama3ToolSchema,
  },
);

// Example usage:
// await llama3Tool.invoke({ input: 'Your prompt here' });
