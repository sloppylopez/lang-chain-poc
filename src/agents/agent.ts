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

interface ProjectFile {
  filename: string;
  code: string;
  directory: string;
}

interface AgentState {
  messages: (HumanMessage | AIMessage | SystemMessage)[];
  additional_kwargs?: {
    nextStep?: 'tools' | 'startProject' | 'createFiles' | 'searchInstructions' | typeof END;
  };
}

// Utility function for logging
const log = (message: string, color: 'blue' | 'red' | 'green' | 'yellow' | 'magenta' | 'cyan' | 'white' = 'white') => {
  const chalkFunction = chalk[color] as unknown as (msg: string) => string;
  console.log(chalkFunction(message));
};

// Utility function to get the last AI message as a string
function getLastAIMessageContentAsString(state: AgentState): string | undefined {
  // Create a copy of the messages array and then reverse it to prevent altering the original state
  const reversedMessages = [...state.messages].reverse();

  // Find the first AIMessage in the reversed array
  const lastMessage = reversedMessages.find((message) => message instanceof AIMessage) as AIMessage | undefined;

  // Ensure the content is of type string
  if (lastMessage) {
    if (typeof lastMessage.content === 'string') {
      return lastMessage.content;
    } else {
      return JSON.stringify(lastMessage.content);  // Convert complex content to string
    }
  }

  return undefined;
}

function getFirstHumanMessageContentAsString(state: AgentState): string | undefined {
  // Find the first HumanMessage in the state.messages array
  const firstHumanMessage = state.messages.find((message) => message instanceof HumanMessage) as HumanMessage | undefined;

  // Check if the content is a string and return it, otherwise return undefined
  if (firstHumanMessage) {
    const content = firstHumanMessage.content;
    if (typeof content === 'string') {
      return content;
    } else {
      return JSON.stringify(content);  // Convert complex content to string if necessary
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
  searchTool,  // Tool to search for online instructions
  createFileTool,
  checkAndInstallDependenciesTool,
  checkIfProjectBuildsTool,
  startProjectTool,
];
const toolNode = new ToolNode<AgentState>(tools);

// Function to handle project scaffolding
async function scaffoldProject(state: AgentState): Promise<Partial<AgentState>> {
  const color = 'yellow';
  log('\n Node: scaffoldProject - Start', color);

  const command = 'npm init -y';  // Non-interactive npm initialization

  try {
    const scaffoldResult = await executeCommandTool.func({ command });
    state.messages.push(new AIMessage({ content: scaffoldResult }));

    const projectQuery = getLastAIMessageContentAsString(state);

    // If no project query is found, end the process
    if (!projectQuery) {
      log('No project query found in the state messages', color);
      return {
        additional_kwargs: {
          nextStep: END, // End the workflow if no project query is found
        },
      };
    }

    // Set up the next step without adding redundant messages
    return {
      additional_kwargs: { nextStep: 'searchInstructions' },
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'unknown error';
    log(`Node: scaffoldProject - Error: ${errorMessage}`, color);
    return { messages: [...state.messages, new AIMessage({ content: `Error: ${errorMessage}` })] };
  }
}

// Function to search for project creation instructions
async function searchForProjectCreationInstructions(state: AgentState): Promise<Partial<AgentState>> {
  const color = 'white';
  log('\n Node: searchForProjectCreationInstructions - Start', color);

  // Use the utility function to get the first human message content
  const query = getFirstHumanMessageContentAsString(state);

  if (!query ) {
    log('No project query found in the first human message for searching instructions', color);
    return { additional_kwargs: { nextStep: END } };
  }

  const searchToolCall = { name: 'searchTool', input: { query } };
  state.messages.push(new AIMessage({ content: `Returning files and content required to: "${query}"...` }));

  try {
    const searchResult = await searchTool.func(searchToolCall.input);

    // Store the result in the AIMessage in a way that it can be parsed in the next node
    state.messages.push(new AIMessage({ content: JSON.stringify(searchResult) }));
    return { additional_kwargs: { nextStep: 'createFiles' } };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'unknown error';
    log(`Node: searchForProjectCreationInstructions - Error: ${errorMessage}`, color);
    return { messages: [...state.messages, new AIMessage({ content: `Error: ${errorMessage}` })] };
  }
}

// File creation node, creating files based on template fetched from search
async function createProjectFiles(state: AgentState): Promise<Partial<AgentState>> {
  const color = 'magenta';
  log(`\n Node: createProjectFiles - Start`, color);

  // Retrieve the last message content which contains the project files
  const projectFilesContent = getLastAIMessageContentAsString(state);

  // Validate the content as JSON
  if (!projectFilesContent) {
    log(`Node: createProjectFiles - No files to create`, color);
    state.messages.push(new AIMessage({ content: `Error: No files to create.` }));
    return { messages: state.messages, additional_kwargs: { nextStep: 'tools' } };
  }

  let projectFiles: ProjectFile[];
  try {
    projectFiles = JSON.parse(projectFilesContent);
  } catch (error) {
    log(`Node: createProjectFiles - Error parsing project files: ${error}`, color);
    state.messages.push(new AIMessage({ content: `Error parsing project files: ${error}` }));
    return { messages: state.messages, additional_kwargs: { nextStep: 'tools' } };
  }

  if (!Array.isArray(projectFiles) || projectFiles.length === 0) {
    log(`Node: createProjectFiles - No valid files to create`, color);
    state.messages.push(new AIMessage({ content: `Error: No valid files to create.` }));
    return { messages: state.messages, additional_kwargs: { nextStep: 'tools' } };
  }

  for (const file of projectFiles) {
    state.messages.push(new AIMessage({ content: `Creating file: ${file.filename}` }));
    try {
      await createFileTool.func({
        filename: file.filename,
        code: file.code,
        directory: file.directory,
      });

    } catch (error) {
      log(`Node: createProjectFiles - Error creating file: ${file.filename} - ${error}`, color);
      state.messages.push(new AIMessage({ content: `Error creating file: ${file.filename} - ${error}` }));
    }
  }

  return { messages: state.messages, additional_kwargs: { nextStep: 'tools' } };
}

// ShouldContinue function for normal workflow
function shouldContinue(state: AgentState): 'tools' | 'handleError' | typeof END {
  let color: 'green' = 'green';
  const messages = state.messages;
  const lastMessage = messages[messages.length - 1] as AIMessage;
  log(`Last Message: ${lastMessage}`, color); // Log successful file creation
  if (lastMessage.tool_calls && lastMessage.tool_calls.length > 0) {
    return 'tools';
  }

  return END;
}

// Workflow setup
const workflow = new StateGraph<AgentState>({ channels: graphState })
  .addNode('scaffoldProject', scaffoldProject)
  .addNode('searchInstructions', searchForProjectCreationInstructions)
  .addNode('createFiles', createProjectFiles)
  .addNode('tools', toolNode)
  .addEdge(START, 'scaffoldProject')  // Start by creating the project scaffold
  .addEdge('scaffoldProject', 'searchInstructions')  // Pass projectQuery to the next node
  .addEdge('searchInstructions', 'createFiles')  // Create project files based on templates
  .addEdge('createFiles', 'tools')  // Proceed to tools for dependency checks and starting the project
  .addConditionalEdges('tools', shouldContinue);

const checkpointer = new MemorySaver();

export const app3 = workflow.compile({ checkpointer });
