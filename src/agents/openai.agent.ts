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

const outputParser = new StringOutputParser();

interface AgentState {
  messages: (HumanMessage | AIMessage)[];
}

const graphState: StateGraphArgs<AgentState>['channels'] = {
  messages: {
    value: (x: HumanMessage[], y: HumanMessage[]) => x.concat(y),
    default: () => [],
  },
};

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

function shouldContinue(state: AgentState): 'tools' | 'handleError' | typeof END {
  const messages = state.messages;
  const lastMessage = messages[messages.length - 1] as AIMessage;

  if (lastMessage.tool_calls?.length) {
    console.log('Tool calls detected:');
    lastMessage.tool_calls.forEach((toolCall) => {
      console.log(`Tool: ${JSON.stringify(toolCall)}`);
    });
    return 'tools';
  }

  return END;
}

async function callModel(state: AgentState): Promise<Partial<AgentState>> {
  const messages = state.messages;
  try {
    const response = await model.invoke(messages);
    // We return a list, because this will get added to the existing list
    return { messages: [response] };
  } catch (error: unknown) {
    if (error instanceof Error) {
      state.messages.push(new AIMessage({ content: `Error: ${error.message}` }));
    } else {
      state.messages.push(new AIMessage({ content: 'Error: unknown error' }));
    }
    return { messages: state.messages }; // Ensure this is returned
  }
}

const workflow = new StateGraph<AgentState>({ channels: graphState })
  .addNode('agent', callModel)
  .addNode('tools', toolNode)
  .addEdge(START, 'agent')
  .addConditionalEdges('agent', shouldContinue)
  .addEdge('tools', 'agent');

const checkpointer = new MemorySaver();

export const app3 = workflow.compile({ checkpointer });

// async function useRunnable() {
//   const initialState = { messages: [new HumanMessage({ content: 'what is the weather in sf' })] };
//   const finalState = await app3.invoke(initialState, { configurable: { thread_id: '42' } });
//   console.log(finalState.messages[finalState.messages.length - 1].content);
// }
//
// useRunnable();
