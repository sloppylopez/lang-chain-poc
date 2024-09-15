import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import { ChatOpenAI } from '@langchain/openai';
import { END, MemorySaver, START, StateGraph, StateGraphArgs } from '@langchain/langgraph';
import { ToolNode } from '@langchain/langgraph/prebuilt';
import createFileTool from '../tools/create-file.tool';
import searchTool from '../tools/search.tool';
import executeCommandTool from '../tools/execute-command.tool';
import checkIfProjectBuildsTool from '../tools/build.tool';
import checkAndInstallDependenciesTool from '../tools/dependencies.tool';
import startProjectTool from '../tools/start.tool';

interface AgentState {
  messages: (HumanMessage | AIMessage | SystemMessage)[];
  additional_kwargs?: {
    nextStep?: 'tools' | 'startProject' | typeof END;
  };
}

const graphState: StateGraphArgs<AgentState>['channels'] = {
  messages: {
    value: (x: AgentState['messages'], y: AgentState['messages']) => x.concat(y),
    default: () => [],
  },
};

const tools = [
  searchTool,
  executeCommandTool,
  createFileTool,
  checkAndInstallDependenciesTool,
  checkIfProjectBuildsTool,
  startProjectTool // Add the new start tool to the list of tools
];
const toolNode = new ToolNode<AgentState>(tools);

const model = new ChatOpenAI({
  model: 'gpt-3.5-turbo', // or 'gpt-4' if you have access
  temperature: 0,
  apiKey: process.env.OPENAI_KEY,
}).bindTools(tools);

function shouldContinue(state: AgentState): 'tools' | 'handleError' | 'startProject' | typeof END {
  const nextStep = state.additional_kwargs?.nextStep;

  if (nextStep === 'tools') {
    return 'tools';
  } else if (nextStep === 'startProject') {
    return 'startProject';
  } else if (nextStep === '__end__') {
    return END;
  }

  const messages = state.messages;
  const lastMessage = messages[messages.length - 1] as AIMessage;

  if (lastMessage.tool_calls && lastMessage.tool_calls.length > 0) {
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

3. **checkAndInstallDependenciesTool**
   - Description: Detects the project type and installs any missing dependencies in the specified directory.
   - Inputs:
     - \`dependencies\`: List of dependencies to install.
     - \`directory\`: The directory where the dependencies should be installed.

4. **checkIfProjectBuildsTool**
   - Description: Checks if the project builds successfully in the specified directory.
   - Inputs:
     - \`directory\`: The directory where the project should be built.

5. **startProjectTool**
   - Description: Attempts to start the project in the specified directory.
   - Inputs:
     - \`directory\`: The directory where the project should be started.

Respond accordingly based on the conversation history and the user's requests. If the user asks to create a Node.js application, you should:

- Use the \`executeCommand\` tool to run \`npm init -y\` in the specified directory.
- Use the \`createFile\` tool to create necessary files like \`index.js\` with the provided code.
- Modify the \`package.json\` file to include the build script.
- Use the \`checkAndInstallDependenciesTool\` to install the dependencies.
- Use the \`checkIfProjectBuildsTool\` to ensure the project builds successfully.
- Finally, use the \`startProjectTool\` to start the project.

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

createFile
Input:
{
  "filename": "package",
  "code": JSON.stringify({
    "name": "experiment",
    "version": "1.0.0",
    "main": "index.js",
    "scripts": {
      "build": "node index.js", // Add your build script here
      "test": "echo \\"Error: no test specified\\" && exit 1"
    },
    "keywords": [],
    "author": "",
    "license": "ISC",
    "description": "",
    "dependencies": {
      "express": "^4.21.0"
    }
  }, null, 2),
  "directory": "C:\\\\Users\\\\sergi\\\\WebstormProjects2\\\\experiment",
  "extension": "json"
}

checkAndInstallDependenciesTool
Input:
{
  "dependencies": ["express"],
  "directory": "C:\\\\Users\\\\sergi\\\\WebstormProjects2\\\\experiment"
}

checkIfProjectBuildsTool
Input:
{
  "directory": "C:\\\\Users\\\\sergi\\\\WebstormProjects2\\\\experiment"
}

startProjectTool
Input:
{
  "directory": "C:\\\\Users\\\\sergi\\\\WebstormProjects2\\\\experiment"
}
          `,
      }),
      ...messages,
    ];

  try {
    const response = (await model.invoke(newMessages)) as AIMessage;

    // Append the response to the messages
    return { messages: [...messages, response] };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'unknown error';
    state.messages.push(new AIMessage({ content: `Error: ${errorMessage}` }));
    return { messages: state.messages };
  }
}

async function installDependencies(state: AgentState): Promise<Partial<AgentState>> {
  const installToolCall = {
    name: 'checkAndInstallDependenciesTool',
    input: {
      dependencies: ['express'], // Example dependencies, could be dynamic based on context
      directory: 'C:\\Users\\sergi\\WebstormProjects2\\experiment',
    },
  };

  state.messages.push(new AIMessage({ content: `Installing dependencies...` }));
  const installResult = await checkAndInstallDependenciesTool.func(installToolCall.input);

  state.messages.push(new AIMessage({ content: installResult }));
  return { messages: state.messages };
}

async function buildCheck(state: AgentState): Promise<Partial<AgentState>> {
  const buildToolCall = {
    name: 'checkIfProjectBuildsTool',
    input: { directory: 'C:\\Users\\sergi\\WebstormProjects2\\experiment' },
  };

  state.messages.push(new AIMessage({ content: `Checking if the project builds successfully...` }));
  const buildResult = await checkIfProjectBuildsTool.func(buildToolCall.input);

  if (buildResult.includes('Build failed')) {
    state.messages.push(new AIMessage({ content: `Build failed: ${buildResult}` }));
    // Indicate to the workflow that it should loop back to the tools step
    return { messages: state.messages, additional_kwargs: { nextStep: 'tools' } };
  } else {
    state.messages.push(new AIMessage({ content: `Build succeeded: ${buildResult}` }));
    // Indicate to the workflow that it should end
    return { messages: state.messages, additional_kwargs: { nextStep: 'startProject' } };
  }
}

async function startProject(state: AgentState): Promise<Partial<AgentState>> {
  const startToolCall = {
    name: 'startProjectTool',
    input: { directory: 'C:\\Users\\sergi\\WebstormProjects2\\experiment' },
  };

  state.messages.push(new AIMessage({ content: `Starting the project...` }));
  const startResult = await startProjectTool.func(startToolCall.input);

  state.messages.push(new AIMessage({ content: startResult }));
  return { messages: state.messages, additional_kwargs: { nextStep: '__end__' } };
}

const workflow = new StateGraph<AgentState>({ channels: graphState })
  .addNode('agent', callModel)
  .addNode('tools', toolNode)
  .addNode('installDependencies', installDependencies) // Add a node to install dependencies
  .addNode('buildCheck', buildCheck) // Add a node to check the build
  .addNode('startProject', startProject) // Add a node to start the project
  .addEdge(START, 'agent')
  .addConditionalEdges('agent', shouldContinue)
  .addEdge('tools', 'installDependencies') // After tools are executed, install dependencies
  .addEdge('installDependencies', 'buildCheck') // After dependencies are installed, check the build
  .addEdge('buildCheck', 'startProject') // After build check, start the project
  .addEdge('startProject', 'agent'); // Loop back to the agent to try and fix any issues

const checkpointer = new MemorySaver();

export const app3 = workflow.compile({ checkpointer });
