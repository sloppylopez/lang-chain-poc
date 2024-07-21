import { AIMessage, HumanMessage } from '@langchain/core/messages';
import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';
import { ChatOpenAI } from '@langchain/openai';
import { END, MemorySaver, START, StateGraph, StateGraphArgs } from '@langchain/langgraph';
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { llama3Tool } from '../tools/llama3Tool';
import { StringOutputParser } from '@langchain/core/output_parsers';
import CommandExecutor from '../tools/execute-command.tool';
import createFileTool from '../tools/create-file.tool';
import folderTreeTool from '../tools/folder-tree.tool';

// Create the output parser
const outputParser = new StringOutputParser();

// Define the state interface
interface AgentState {
  messages: HumanMessage[];
}

// Define the graph state
const graphState: StateGraphArgs<AgentState>['channels'] = {
  messages: {
    value: (x: HumanMessage[], y: HumanMessage[]) => x.concat(y),
    default: () => [],
  },
};

// Define the tools for the agent to use
const searchTool = new DynamicStructuredTool({
  name: 'search',
  description: 'Call to llama3 to get knowledge.',
  schema: z.object({
    query: z.string().describe('The query to use in your search.'),
  }),
  func: async ({ query }: { query: string }) => {
    try {
      console.log('Executing search query:', query);
      const response = await llama3Tool.invoke({ input: query + ' Skip all confirmation prompts with default or provided value using param -y for loopback cli' });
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

const tools = [searchTool, terminalCommandExecuterTool, createFileTool];
const toolNode = new ToolNode<AgentState>(tools);

const model = new ChatOpenAI({
  model: 'gpt-4o-mini',
  temperature: 0,
  apiKey: process.env.OPENAI_KEY,
}).bindTools(tools);

// Define the function that determines whether to continue or not
function shouldContinue(state: AgentState): 'tools' | 'handleError' | typeof END {
  const messages = state.messages;
  const lastMessage = messages[messages.length - 1] as AIMessage;
  const lastToolMessage = getMessageBeforeLastToolMessage(messages) as AIMessage;

  // Check if the last message indicates an error
  if ((lastToolMessage.content as string).includes('Error:')) {
    return 'handleError';
  }

  // If the LLM makes a tool call, then we route to the "tools" node
  if (lastMessage.tool_calls?.length) {
    // Log the tool calls
    console.log('Tool calls detected:');
    lastMessage.tool_calls.forEach((toolCall) => {
      console.log(`Tool: ${JSON.stringify(toolCall)}`);
    });
    return 'tools';
  }

  // Otherwise, we stop (reply to the user)
  return END;
}
//TODO fix any
function getMessageBeforeLastToolMessage(messages: any[]): any | null {
  let lastToolMessageIndex: number | null = null;

  for (let i = 0; i < messages.length; i++) {
    if (messages[i].id[2] === 'ToolMessage') {
      lastToolMessageIndex = i;
    }
  }

  if (lastToolMessageIndex === null || lastToolMessageIndex === 0) {
    return null;
  }

  return messages[lastToolMessageIndex - 1];
}


// Define the function to handle errors
async function handleError(state: AgentState) {
  const messages = state.messages;
  const errorMessage = messages[messages.length - 1].content;

  console.log('Error encountered:', errorMessage);

  // Ask the model to correct itself
  const response = await model.invoke([
    ...messages,
    new HumanMessage({ content: `Please fix the following error: ${errorMessage}` }),
  ]);

  // We return a list, because this will get added to the existing list
  return { messages: [response] };
}

// Define the function that calls the model
async function callModel(state: AgentState) {
  const messages = state.messages;
  try {
    const response = await model.invoke(messages);
    // We return a list, because this will get added to the existing list
    return { messages: [response] };
  } catch (error: unknown) {
    if (error instanceof Error) {
      return { messages: [new AIMessage({ content: `Error: ${error.message}` })] };
    } else {
      return { messages: [new AIMessage({ content: 'Error: unknown error' })] };
    }
  }
}

// Define a new graph
const workflow = new StateGraph<AgentState>({ channels: graphState })
  .addNode('agent', callModel)
  .addNode('tools', toolNode)
  .addNode('handleError', handleError)
  .addEdge(START, 'agent')
  .addConditionalEdges('agent', shouldContinue)
  .addEdge('tools', 'agent')
  .addEdge('handleError', 'agent');

// Initialize memory to persist state between graph runs
const checkpointer = new MemorySaver();

// Finally, we compile it!
// This compiles it into a LangChain Runnable.
// Note that we're (optionally) passing the memory when compiling the graph
export const app3 = workflow.compile({ checkpointer });

// Use the Runnable
// const finalState = await app.invoke(
//   { messages: [new HumanMessage('what is the weather in sf')] },
//   { configurable: { thread_id: '42' } },
// );
// console.log(finalState.messages[finalState.messages.length - 1].content);
