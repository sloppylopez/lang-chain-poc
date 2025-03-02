import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import { ChatOpenAI } from '@langchain/openai';
import { END, MemorySaver, START, StateGraph, StateGraphArgs } from '@langchain/langgraph';
import { ToolNode } from '@langchain/langgraph/prebuilt';
import chalk from 'chalk';
import createFileTool from '../tools/create-file.tool';
import searchTool from '../tools/search.tool';
import executeCommandTool from '../tools/execute-command.tool';
import checkAndInstallDependenciesTool from '../tools/dependencies.tool';
import checkIfProjectBuildsTool from '../tools/build.tool';
import startProjectTool from '../tools/start.tool';

interface AgentState {
  messages: (HumanMessage | AIMessage | SystemMessage)[];
  additional_kwargs?: {
    nextStep?: 'tools' | typeof END;
  };
}

// Utility function for logging
const log = (
  message: string,
  color: 'blue' | 'red' | 'green' | 'yellow' | 'magenta' | 'cyan' | 'white' = 'white'
) => {
  const chalkFunction = chalk[color] as unknown as (msg: string) => string;
  console.log(chalkFunction(message));
};

const graphState: StateGraphArgs<AgentState>['channels'] = {
  messages: {
    value: (x: AgentState['messages'], y: AgentState['messages']) => x.concat(y),
    default: () => [],
  },
};

// Define all tools, including the new ones
const tools = [
  searchTool, // Uses llama3Tool to get project instructions
  createFileTool,
  executeCommandTool,
  checkAndInstallDependenciesTool,
  // Additional tools
  // scaffoldProjectTool, // We'll create this tool
  // createProjectFilesTool, // We'll create this tool
];

const toolNode = new ToolNode<AgentState>(tools);

const model = new ChatOpenAI({
  model: 'gpt-3.5-turbo', // or 'gpt-4' if you have access
  temperature: 0,
  apiKey: process.env.OPENAI_KEY,
}).bindTools(tools);

// Updated shouldContinue function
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
  log(`Node: callModel - Start`, 'blue');

  const messages = state.messages;
  const hasSystemPrompt = messages.some((msg) => msg._getType() === 'system');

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

1. **search**
   - Description: Call to llama3 to get knowledge about content of files to be used to create our project/code in local.
   - Inputs:
     - \`query\`: The query to use in your search.

2. **createFileTool**
   - Description: Creates a file with the given filename, content, and directory.
   - Inputs:
     - \`filename\`: The name of the file to create, does not contain folder path in any case, only filename and extension.
     - \`code\`: The code or content to write into the file.
     - \`directory\`: The full folder path to the file, which is always C:\\Users\\sergi\\WebstormProjects2\\experiment.

3. **executeCommandTool**
   - Description: Executes a shell command in a specified directory.
   - Inputs:
     - \`command\`: The command to execute.
     - \`directory\`: The directory in which to execute the command.

4. **checkAndInstallDependenciesTool**
   - Description: Detects the project type and installs any missing dependencies in the specified directory.
   - Inputs:
     - \`dependencies\`: List of dependencies to install.
     - \`directory\`: The directory where the dependencies should be installed.

Respond accordingly based on the conversation history and the user's requests. If the user asks to create a Node.js application, you should:

- Use the \`executeCommandTool\` to run \`npm init -y\` in the specified directory.
- Use the \`search\` tool to get instructions for creating necessary files like \`index.js\` with the provided code.
- Use the \`createFileTool\` to create those files in the specified directory.
- Modify the \`package.json\` file if needed using \`createFileTool\`.
- Use the \`checkAndInstallDependenciesTool\` to install any required dependencies.
          `,
      }),
      ...messages,
    ];

  try {
    const response = (await model.invoke(newMessages)) as AIMessage;
    log(`Node: callModel - Success`, 'blue');

    return { messages: [...messages, response] };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'unknown error';
    log(`Node: callModel - Error: ${errorMessage}`, 'red');
    return { messages: [...messages, new AIMessage({ content: `Error: ${errorMessage}` })] };
  }
}

// Workflow setup
const workflow = new StateGraph<AgentState>({ channels: graphState })
  .addNode('agent', callModel)
  .addNode('tools', toolNode)
  .addEdge(START, 'agent')
  .addConditionalEdges('agent', shouldContinue)
  .addEdge('tools', 'agent');

const checkpointer = new MemorySaver();

export const app3 = workflow.compile({ checkpointer });
