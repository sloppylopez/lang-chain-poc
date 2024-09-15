import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import { ChatOpenAI } from '@langchain/openai';
import { END, MemorySaver, START, StateGraph, StateGraphArgs } from '@langchain/langgraph';
import { ToolNode } from '@langchain/langgraph/prebuilt';
import createFileTool from '../tools/create-file.tool';
import searchTool from '../tools/search.tool';
import executeCommandTool from '../tools/execute-command.tool';

interface AgentState {
  messages: (HumanMessage | AIMessage | SystemMessage)[];
}

const graphState: StateGraphArgs<AgentState>['channels'] = {
  messages: {
    value: (x: AgentState['messages'], y: AgentState['messages']) => x.concat(y),
    default: () => [],
  },
};

const tools = [searchTool, executeCommandTool, createFileTool];
const toolNode = new ToolNode<AgentState>(tools);

const model = new ChatOpenAI({
  model: 'gpt-3.5-turbo', // or 'gpt-4' if you have access
  temperature: 0,
  apiKey: process.env.OPENAI_KEY,
}).bindTools(tools);

function shouldContinue(state: AgentState): 'tools' | 'handleError' | typeof END {
  const messages = state.messages;
  const lastMessage = messages[messages.length - 1] as AIMessage;

  if (lastMessage.tool_calls && lastMessage.tool_calls.length > 0) {
    lastMessage.tool_calls.forEach((toolCall) => {
      console.log(`Tool Call: ${JSON.stringify(toolCall)}`);
    });
    return 'tools';
  }

  return END;
}

async function callModel(state: AgentState): Promise<Partial<AgentState>> {
  const messages = state.messages;

  // Check if the system prompt is already included
  const hasSystemPrompt = messages.some((msg) => msg._getType() === 'system');

  // If not, prepend the system prompt
  const newMessages = hasSystemPrompt
    ? messages
    : [
      new SystemMessage({
        content: `
You are an AI assistant capable of performing actions using tools. When you need to perform an action, generate a tool call in the following format:

[TOOL NAME]
Input:
{
  "parameter1": "value1",
  "parameter2": "value2",
  ...
}

Available tools:

1. **createFile**
   - Description: Creates a file with the given filename, content, directory, and extension.
   - Inputs:
     - \`filename\`: The name of the file to create.
     - \`code\`: The code or content to write into the file.
     - \`directory\`: The directory where the file should be created.
     - \`extension\`: The file extension (e.g., 'js', 'ts').

2. **executeCommand**
   - Description: Executes a shell command in a specified directory.
   - Inputs:
     - \`command\`: The command to execute.
     - \`directory\`: The directory in which to execute the command.

Respond accordingly based on the conversation history and the user's requests. If the user asks to create a Node.js application, you should:

- Use the \`executeCommand\` tool to run \`npm init -y\` in the specified directory.
- Use the \`createFile\` tool to create necessary files like \`index.js\` with the provided code.

Example:

User: Create a Node.js app in the directory \`C:\\\\Users\\\\sergi\\\\WebstormProjects2\\\\experiment\`.

Assistant:

executeCommand
Input:
{
  "command": "npm init -y",
  "directory": "C:\\\\Users\\\\sergi\\\\WebstormProjects2\\\\experiment"
}

createFile
Input:
{
  "filename": "index",
  "code": "// Your Node.js code here",
  "directory": "C:\\\\Users\\\\sergi\\\\WebstormProjects2\\\\experiment",
  "extension": "js"
}
          `,
      }),
      ...messages,
    ];

  try {
    const response = (await model.invoke(newMessages)) as AIMessage;

    // Append the response to the messages
    return { messages: [response] };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'unknown error';
    state.messages.push(new AIMessage({ content: `Error: ${errorMessage}` }));
    return { messages: state.messages };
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
