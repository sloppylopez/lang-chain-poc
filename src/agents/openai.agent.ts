import {AIMessage, HumanMessage} from '@langchain/core/messages';
import {ChatOpenAI} from '@langchain/openai';
import {END, MemorySaver, START, StateGraph, StateGraphArgs} from '@langchain/langgraph';
import {ToolNode} from '@langchain/langgraph/prebuilt';
import createFileTool from '../tools/create-file.tool';
import searchTool from '../tools/search.tool';
import terminalCommandExecuterTool from '../tools/terminal-command-executer.tool';

interface AgentState {
  messages: (HumanMessage | AIMessage)[];
}

const graphState: StateGraphArgs<AgentState>['channels'] = {
  messages: {
    value: (x: HumanMessage[], y: HumanMessage[]) => x.concat(y),
    default: () => [],
  },
};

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
    return {messages: [response]};
  } catch (error: unknown) {
    if (error instanceof Error) {
      state.messages.push(new AIMessage({content: `Error: ${error.message}`}));
    } else {
      state.messages.push(new AIMessage({content: 'Error: unknown error'}));
    }
    return {messages: state.messages}; // Ensure this is returned
  }
}

const workflow = new StateGraph<AgentState>({channels: graphState})
  .addNode('agent', callModel)
  .addNode('tools', toolNode)
  .addEdge(START, 'agent')
  .addConditionalEdges('agent', shouldContinue)
  .addEdge('tools', 'agent');

const checkpointer = new MemorySaver();

export const app3 = workflow.compile({checkpointer});
