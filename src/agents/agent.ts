import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import { ChatOpenAI } from '@langchain/openai';
import { END, MemorySaver, START, StateGraph, StateGraphArgs } from '@langchain/langgraph';
import { ToolNode } from '@langchain/langgraph/prebuilt';
import chalk from 'chalk';
import createFileTool from '../tools/create-file.tool';
import searchTool from '../tools/search.tool'; // New search tool for retrieving project creation steps
import executeCommandTool from '../tools/execute-command.tool';
import checkAndInstallDependenciesTool from '../tools/dependencies.tool';
import checkIfProjectBuildsTool from '../tools/build.tool';
import startProjectTool from '../tools/start.tool';

interface AgentState {
  messages: (HumanMessage | AIMessage | SystemMessage)[];
  additional_kwargs?: {
    nextStep?: 'tools' | 'startProject' | typeof END;
  };
}

const log = (message: string, color: 'blue' | 'red' | 'green' | 'yellow' | 'magenta' | 'cyan' | 'white' = 'white') => {
  const chalkFunction = chalk[color] as unknown as (msg: string) => string;
  try {
    console.log(chalkFunction(message));
  } catch (e) {
    console.log(message);
  }
};

const graphState: StateGraphArgs<AgentState>['channels'] = {
  messages: {
    value: (x: AgentState['messages'], y: AgentState['messages']) => x.concat(y),
    default: () => [],
  },
};

// Register the tool in the tools array
const tools = [
  searchTool,  // New tool to search for online instructions
  createFileTool,
  checkAndInstallDependenciesTool,
  checkIfProjectBuildsTool,
  startProjectTool,
];
const toolNode = new ToolNode<AgentState>(tools);

const model = new ChatOpenAI({
  model: 'gpt-3.5-turbo',
  temperature: 0,
  apiKey: process.env.OPENAI_KEY,
}).bindTools(tools);

// Call Model function to search for instructions on creating project without interactivity
async function searchForProjectCreationInstructions(state: AgentState): Promise<Partial<AgentState>> {
  log(`Node: searchForProjectCreationInstructions - Start`, 'blue');

  const query = 'How to create a Nuxt 3 project without interactivity';
  const searchToolCall = {
    name: 'searchTool',
    input: { query },
  };

  state.messages.push(new AIMessage({ content: `Searching online for non-interactive project setup...` }));

  try {
    const searchResult = await searchTool.func(searchToolCall.input);
    log(`Node: searchForProjectCreationInstructions - Result: ${searchResult}`, 'cyan');
    state.messages.push(new AIMessage({ content: searchResult }));

    // After search, move on to file creation based on the retrieved template
    return { messages: state.messages, additional_kwargs: { nextStep: 'tools' } };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'unknown error';
    log(`Node: searchForProjectCreationInstructions - Error: ${errorMessage}`, 'red');
    return { messages: [...state.messages, new AIMessage({ content: `Error: ${errorMessage}` })] };
  }
}

// File creation node, creating files based on template fetched from search
async function createProjectFiles(state: AgentState): Promise<Partial<AgentState>> {
  log(`Node: createProjectFiles - Start`, 'green');

  const projectFiles = [
    {
      filename: 'package.json',
      code: JSON.stringify({
        name: 'nuxt3-project',
        version: '1.0.0',
        scripts: {
          dev: 'nuxt dev',
          build: 'nuxt build',
          start: 'nuxt start',
        },
        dependencies: {
          nuxt: '^3.0.0',
        },
      }, null, 2),
      extension: 'json',
      directory: 'C:\\Users\\sergi\\WebstormProjects2\\experiment',
    },
    {
      filename: 'nuxt.config.ts',
      code: `
        export default defineNuxtConfig({
          ssr: true,
          target: 'static',
        })
      `,
      extension: 'ts',
      directory: 'C:\\Users\\sergi\\WebstormProjects2\\experiment',
    },
    {
      filename: 'pages/index.vue',
      code: `
        <template>
          <h1>Hello Nuxt 3</h1>
        </template>
      `,
      extension: 'vue',
      directory: 'C:\\Users\\sergi\\WebstormProjects2\\experiment',
    },
  ];

  for (const file of projectFiles) {
    state.messages.push(new AIMessage({ content: `Creating file: ${file.filename}` }));
    await createFileTool.func({
      filename: file.filename,
      code: file.code,
      directory: file.directory,
      extension: file.extension,
    });
  }

  return { messages: state.messages, additional_kwargs: { nextStep: 'tools' } };
}

// ShouldContinue function for normal workflow
function shouldContinue(state: AgentState): 'tools' | 'handleError' | typeof END {
  const messages = state.messages;
  const lastMessage = messages[messages.length - 1] as AIMessage;

  if (lastMessage.tool_calls && lastMessage.tool_calls.length > 0) {
    return 'tools';
  }

  return END;
}

// Workflow setup
const workflow = new StateGraph<AgentState>({ channels: graphState })
  .addNode('searchInstructions', searchForProjectCreationInstructions)
  .addNode('createFiles', createProjectFiles)
  .addNode('tools', toolNode)
  .addEdge(START, 'searchInstructions')  // Start by searching instructions
  .addEdge('searchInstructions', 'createFiles')  // Create project files based on instructions
  .addEdge('createFiles', 'tools')  // Proceed to tools for dependency checks and starting the project
  .addConditionalEdges('tools', shouldContinue);

const checkpointer = new MemorySaver();

export const app3 = workflow.compile({ checkpointer });
