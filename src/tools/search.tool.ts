import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';
import { llama3Tool } from './llama3Tool';
import { StringOutputParser } from '@langchain/core/output_parsers';

const outputParser = new StringOutputParser();

// Adjust the searchTool to return files in the expected format
const searchTool = new DynamicStructuredTool({
  name: 'search',
  description: 'Call to llama3 to get knowledge about content of files to be used to create our project/code in local.',
  schema: z.object({
    query: z.string().describe('The query to use in your search.'),
  }),
  func: async ({ query }: { query: string }): Promise<string> => {
    try {
      console.log('Executing offline search query:', query);

      // Refined prompt to ask for only valid JSON data with parseable code
      const response = await llama3Tool.invoke({
        input: `Please return only a valid JSON array of objects. Each object should represent a file required to fulfill the query: "${query}". The JSON must be parseable, with no additional explanations or text. Each object should have the properties: directory, filename, code. The "code" property must contain valid, parseable code. If the code is in a specific language, it should be well-formed. Do not include any text outside the JSON array. The directory will be empty if we need to create the file in the root project, and it will be /dir1/dir2.. if they need more directories inside root folder, assume root folder is always C:\\Users\\sergi\\WebstormProjects2\\experiment`,
      });

      // Return the response if it is valid
      return JSON.parse(response as string);
    } catch (error: unknown) {
      if (error instanceof Error) {
        return `Error: The response could not be parsed as valid JSON. Please ensure that the code and structure are correct. Details: ${error.message}`;
      } else {
        return 'Error: Unknown issue while validating the response.';
      }
    }
  },
});

export default searchTool;
