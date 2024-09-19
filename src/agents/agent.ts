import {AIMessage, HumanMessage, SystemMessage} from '@langchain/core/messages';
import {ChatOpenAI} from '@langchain/openai';
import {END, MemorySaver, START, StateGraph, StateGraphArgs} from '@langchain/langgraph';
import {ToolNode} from '@langchain/langgraph/prebuilt';
import chalk from 'chalk';
import createFileTool from '../tools/create-file.tool';
import searchTool from '../tools/search.tool';
import executeCommandTool from '../tools/execute-command.tool';
import checkAndInstallDependenciesTool from '../tools/dependencies.tool';
import checkIfProjectBuildsTool from '../tools/build.tool';
import startProjectTool from '../tools/start.tool';

// Define the ProjectFile interface here
interface ProjectFile {
  filename: string;
  code: string;
  directory?: string;
  extension: string;
}

interface AgentState {
  messages: (HumanMessage | AIMessage | SystemMessage)[];
  additional_kwargs?: {
    projectQuery?: string;
    nextStep?: 'tools' | 'startProject' | 'createFiles' | 'searchInstructions' | typeof END;
    projectFiles?: ProjectFile[];
  };
}

// Utility function for logging
const log = (message: string, color: 'blue' | 'red' | 'green' | 'yellow' | 'magenta' | 'cyan' | 'white' = 'white') => {
  const chalkFunction = chalk[color] as unknown as (msg: string) => string;
  try {
    console.log(chalkFunction(message));
  } catch (e) {
    console.log(message);
  }
};

// Utility function to extract the project query from the first HumanMessage in the state
function extractProjectQueryFromState(state: AgentState): string | undefined {
  const firstHumanMessage = state.messages.find((message) => message instanceof HumanMessage) as HumanMessage | undefined;

  // If we found a HumanMessage, return its content as the project query
  if (firstHumanMessage) {
    const content = firstHumanMessage.content;
    if (typeof content === 'string') {
      return content;
    }
  }
  return undefined;
}

const graphState: StateGraphArgs<AgentState>['channels'] = {
  messages: {
    value: (x: AgentState['messages'], y: AgentState['messages']) => x.concat(y),
    default: () => [],
  },
};

// Register the tools in the tools array
const tools = [
  searchTool,  // New tool to search for online instructions
  createFileTool,
  checkAndInstallDependenciesTool,
  checkIfProjectBuildsTool,
  startProjectTool,
];
const toolNode = new ToolNode<AgentState>(tools);

// Function to handle project scaffolding
async function scaffoldProject(state: AgentState): Promise<Partial<AgentState>> {
  log('Node: scaffoldProject - Start', 'yellow');

  const command = 'npm init -y';  // Non-interactive npm initialization

  try {
    const scaffoldResult = await executeCommandTool.func({command});
    log(`Node: scaffoldProject - Result: ${scaffoldResult}`, 'cyan');
    state.messages.push(new AIMessage({content: scaffoldResult}));

    // Extract projectQuery from the first human message
    const projectQuery = extractProjectQueryFromState(state);

    if (!projectQuery) {
      log('No project query found in the state messages', 'red');
      return {
        messages: state.messages,
        additional_kwargs: {
          nextStep: END, // End the workflow if no project query is found
        },
      };
    }

    // Set up the next step
    return {
      messages: state.messages,
      additional_kwargs: {
        nextStep: 'searchInstructions',
        projectQuery: projectQuery, // Ensure it's passed to the next node
      },
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'unknown error';
    log(`Node: scaffoldProject - Error: ${errorMessage}`, 'red');
    return {messages: [...state.messages, new AIMessage({content: `Error: ${errorMessage}`})]};
  }
}

// Function to search for project creation instructions
async function searchForProjectCreationInstructions(state: AgentState): Promise<Partial<AgentState>> {
  log(`Node: searchForProjectCreationInstructions - Start`, 'blue');

  const query = extractProjectQueryFromState(state);

  if (!query) {
    log('No project query found in the state messages for searching instructions', 'red');
    return {
      messages: state.messages,
      additional_kwargs: {
        nextStep: END, // End the workflow if no project query is found
      },
    };
  }

  log(`Using project query: ${query}`, 'cyan');

  const searchToolCall = {
    name: 'searchTool',
    input: {query},
  };

  state.messages.push(new AIMessage({content: `Returning files and content required to: "${query}"...`}));

  try {
    // Assuming searchResult is already parsed as an array of ProjectFile objects
    const searchResult = await searchTool.func(searchToolCall.input);
    log(`Node: searchForProjectCreationInstructions - Result: ${JSON.stringify(searchResult)}`, 'cyan');

    // Check if the searchResult is in the correct format
    if (!Array.isArray(searchResult) || !searchResult.every(file => file.filename && file.code && file.extension)) {
      throw new Error('Invalid project files format received from search tool.');
    }

    // Pass the project files data to the next node
    return {
      messages: state.messages,
      additional_kwargs: {
        nextStep: 'createFiles',
        projectFiles: searchResult, // Directly pass the project files to the next node
      },
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'unknown error';
    log(`Node: searchForProjectCreationInstructions - Error: ${errorMessage}`, 'red');
    return {messages: [...state.messages, new AIMessage({content: `Error: ${errorMessage}`})]};
  }
}

// File creation node, creating files based on template fetched from search
async function createProjectFiles(state: AgentState): Promise<Partial<AgentState>> {
  log(`Node: createProjectFiles - Start`, 'green');

  // Retrieve project files data from the state
  const projectFiles = state.additional_kwargs?.projectFiles || [];

  log(`Retrieved project files: ${JSON.stringify(projectFiles)}`, 'cyan'); // Log the received project files

  if (projectFiles.length === 0) {
    log(`Node: createProjectFiles - No files to create`, 'red');
    state.messages.push(new AIMessage({ content: `Error: No files to create.` }));
    return { messages: state.messages, additional_kwargs: { nextStep: 'tools' } };
  }

  // Create files dynamically based on the search result
  for (const file of projectFiles) {
    state.messages.push(new AIMessage({ content: `Creating file: ${file.filename}` }));

    try {
      await createFileTool.func({
        filename: file.filename,
        code: file.code,
        directory: file.directory || 'C:\\Users\\sergi\\WebstormProjects2\\experiment',
        extension: file.extension,
      });
      log(`File created successfully: ${file.filename}`, 'green'); // Log successful file creation
    } catch (error) {
      log(`Node: createProjectFiles - Error creating file: ${file.filename} - ${error}`, 'red');
      state.messages.push(new AIMessage({ content: `Error creating file: ${file.filename} - ${error}` }));
    }
  }

  return { messages: state.messages, additional_kwargs: { nextStep: 'tools' } };
}

// Refactored ShouldContinue function for normal workflow
function shouldContinue(state: AgentState): 'tools' | 'handleError' | typeof END {
  const messages = state.messages;

  // Extract the first human message content
  const projectQuery = extractProjectQueryFromState(state);

  if (!projectQuery) {
    log('No project query found in the state messages for continuation', 'red');
    return END;
  }

  // Check if the last message has tool calls
  const lastMessage = messages[messages.length - 1] as AIMessage;

  if (lastMessage.tool_calls && lastMessage.tool_calls.length > 0) {
    return 'tools';
  }

  return END;
}

// Workflow setup
const workflow = new StateGraph<AgentState>({channels: graphState})
  .addNode('scaffoldProject', scaffoldProject) // Start with scaffolding using the scaffoldProject function
  .addNode('searchInstructions', searchForProjectCreationInstructions)
  .addNode('createFiles', createProjectFiles)
  .addNode('tools', toolNode)
  .addEdge(START, 'scaffoldProject')  // Start by creating the project scaffold
  .addEdge('scaffoldProject', 'searchInstructions')  // Pass projectQuery to the next node
  .addEdge('searchInstructions', 'createFiles')  // Create project files based on templates
  .addEdge('createFiles', 'tools')  // Proceed to tools for dependency checks and starting the project
  .addConditionalEdges('tools', shouldContinue);

const checkpointer = new MemorySaver();

export const app3 = workflow.compile({checkpointer});

// Start the workflow with the initial state
// app3.run({ messages: [] });
