import { StringOutputParser } from '@langchain/core/output_parsers';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { llama3Tool } from '../tools/llama3Tool';  // Adjust the import path as necessary

// Create the prompt template with proper initialization
const promptTemplate = ChatPromptTemplate.fromTemplate(`
  System: You are a helpful assistant.
  User: {input}
`);

// Create the output parser
const outputParser = new StringOutputParser();

// Define the agent's behavior
export async function askQuestion(question: string) {
  const formattedPrompt = await promptTemplate.format({ input: question });
  console.log('Formatted Prompt:', formattedPrompt); // Logging the formatted prompt for debugging

  try {
    const response = await llama3Tool.invoke({ input: formattedPrompt });
    const parsedResponse = await outputParser.parse(response as string);
    console.log('Answer:', parsedResponse);
    return parsedResponse;
  } catch (error) {
    console.error('Error in askQuestion:', error);
    throw error;
  }
}
