import {StringOutputParser} from '@langchain/core/output_parsers';
import {ChatPromptTemplate} from '@langchain/core/prompts';
import {Llama3Tool} from '../tools/llama3Tool';

// Initialize the tool
const llama3Tool = new Llama3Tool('http://localhost:11434/api/generate');

// Create the prompt template with proper initialization
const promptTemplate = ChatPromptTemplate.fromTemplate(`
  System: You are a helpful assistant.
  User: {input}
`);

// Create the output parser
const outputParser = new StringOutputParser();

// Define the agent's behavior
export async function askQuestion(question: string) {
  const formattedPrompt = await promptTemplate.format({input: question});
  console.log('Formatted Prompt:', formattedPrompt); // Logging the formatted prompt for debugging
  const response = await llama3Tool.callTool(formattedPrompt);
  const parsedResponse = await outputParser.parse(response as string);
  console.log('Answer:', parsedResponse);
  return parsedResponse;
}