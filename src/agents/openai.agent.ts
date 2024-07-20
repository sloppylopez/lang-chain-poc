import {AIMessage, HumanMessage} from '@langchain/core/messages';
import {DynamicStructuredTool} from '@langchain/core/tools';
import {z} from 'zod';
import {ChatOpenAI} from '@langchain/openai';
import {END, MemorySaver, START, StateGraph, StateGraphArgs} from '@langchain/langgraph';
import {ToolNode} from '@langchain/langgraph/prebuilt';
import {llama3Tool} from '../tools/llama3Tool';
import {StringOutputParser} from '@langchain/core/output_parsers';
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
  func: async ({query}: {query: string}) => {
    console.log('Executing search query:', query);
    const response = await llama3Tool.invoke({input: query + ' Skip all confirmation prompts with default or provided value using param -y for loopback cli'});
    return await outputParser.parse(response as string);
  },
});

const terminalCommandExecuterTool = new DynamicStructuredTool({
  name: 'terminalCommandExecutor',
  description: 'Executes terminal commands in a safe directory.',
  schema: z.object({
    command: z.string().describe('The terminal command to execute.'),
  }),
  func: CommandExecutor.executeCommand,
});

const tools = [searchTool, terminalCommandExecuterTool, createFileTool, folderTreeTool];
const toolNode = new ToolNode<AgentState>(tools);

const model = new ChatOpenAI({
  model: 'gpt-4o-mini',
  temperature: 0,
  apiKey: process.env.OPENAI_KEY,
}).bindTools(tools);

// Define the function that determines whether to continue or not
function shouldContinue(state: AgentState): 'tools' | typeof END {
  const messages = state.messages;
  const lastMessage = messages[messages.length - 1] as AIMessage;

  // If the LLM makes a tool call, then we route to the "tools" node
  if (lastMessage.tool_calls?.length) {
    // Log the tool calls
    console.log('Tool calls detected:');
    lastMessage.tool_calls.forEach((toolCall) => {
      console.log(`Tool: ${JSON.stringify(toolCall)}`);
      // console.log("Parameters:", toolCall.parameters);
    });
    return 'tools';
  }
  // Otherwise, we stop (reply to the user)
  return END;
}

// Define the function that calls the model
async function callModel(state: AgentState) {
  const messages = state.messages;
  const response = await model.invoke(messages);

  // We return a list, because this will get added to the existing list
  return {messages: [response]};
}

// Define a new graph
const workflow = new StateGraph<AgentState>({channels: graphState})
  .addNode('agent', callModel)
  .addNode('tools', toolNode)
  .addEdge(START, 'agent')
  .addConditionalEdges('agent', shouldContinue)
  .addEdge('tools', 'agent');

// Initialize memory to persist state between graph runs
const checkpointer = new MemorySaver();

// Finally, we compile it!
// This compiles it into a LangChain Runnable.
// Note that we're (optionally) passing the memory when compiling the graph
export const app3 = workflow.compile({checkpointer});

// Use the Runnable
// const finalState = await app.invoke(
//   {messages: [new HumanMessage('what is the weather in sf')]},
//   {configurable: {thread_id: '42'}},
// );
// console.log(finalState.messages[finalState.messages.length - 1].content);
