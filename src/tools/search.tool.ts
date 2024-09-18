import {DynamicStructuredTool} from '@langchain/core/tools';
import {z} from 'zod';
import {llama3Tool} from './llama3Tool';
import {StringOutputParser} from '@langchain/core/output_parsers';

const outputParser = new StringOutputParser();
// npx create-nuxt-app . --answers '{"name": "my-nuxt-app","language": "typescript","pm": "npm","ui": "tailwind","features": ["axios", "pwa"],"linter": ["prettier"],"test": "jest","mode": "universal","target": "static","devTools": []}'

const searchTool = new DynamicStructuredTool({
  name: 'search',
  description: 'Call to llama3 to get knowledge.',
  schema: z.object({
    query: z.string().describe('The query to use in your search.'),
  }),
  func: async ({query}: {query: string}) => {
    try {
      console.log('Executing search query:', query);
      const response = await llama3Tool.invoke({input: query + ' Skip all confirmation prompts with default or provided value using param -y for loopback cli'});
      return await outputParser.parse(response as string);
    } catch (error: unknown) {
      if (error instanceof Error) {
        return `Error executing search query: ${error.message}`;
      } else {
        return 'Error executing search query: unknown error';
      }
    }
  },
});
export default searchTool;