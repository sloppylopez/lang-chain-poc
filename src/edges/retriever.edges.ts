import { END, MessageGraph, START } from '@langchain/langgraph';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { pull } from 'langchain/hub';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { z } from 'zod';
import { AIMessage, BaseMessage, BaseMessageLike, FunctionMessage } from '@langchain/core/messages';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { ChatOpenAI } from '@langchain/openai';
import { createRetrieverTool } from 'langchain/tools/retriever';
import { initRetrieverClient } from '../clients/retriever.client';
import { ToolExecutor } from '@langchain/langgraph/prebuilt';
import { BasePromptValueInterface } from '@langchain/core/prompt_values';

let tools: any[] = [];
let toolExecutor: ToolExecutor;

async function initializeTools() {
  const retrieverClient = await initRetrieverClient();
  const tool = createRetrieverTool(
    retrieverClient,
    {
      name: 'retrieve_blog_posts',
      description:
        'Search and return information about Lilian Weng blog posts on LLM agents, prompt engineering, and adversarial attacks on LLMs.',
    },
  );

  tools = [tool];
  toolExecutor = new ToolExecutor({
    tools,
  });
}

function shouldRetrieve(state: string | any[]) {
  console.log('---DECIDE TO RETRIEVE---');
  const lastMessage = state[state.length - 1];
  // If there is no function call then we finish.
  if (!lastMessage.additional_kwargs.function_call) {
    console.log('---DECISION: DO NOT RETRIEVE / DONE---');
    return END;
  }
  console.log('---DECISION: RETRIEVE---');
  return 'retrieve';
}

async function gradeDocuments(state: BaseMessage[]) {
  console.log('---GET RELEVANCE---');
  // Output
  const output = zodToJsonSchema(z.object({
    binaryScore: z.string().describe('Relevance score \'yes\' or \'no\''),
  }));

  const tool = {
    name: 'give_relevance_score',
    description: 'Give a relevance score to the retrieved documents.',
    parameters: output,
    required: ['binaryScore'],
  };

  const prompt = ChatPromptTemplate.fromTemplate(
    `You are a grader assessing relevance of retrieved docs to a user question.
  Here are the retrieved docs:
  \n ------- \n
  {context} 
  \n ------- \n
  Here is the user question: {question}
  If the content of the docs are relevant to the users question, score them as relevant.
  Give a binary score 'yes' or 'no' score to indicate whether the docs are relevant to the question.
  Yes: The docs are relevant to the question.
  No: The docs are not relevant to the question.`,
  );

  const model = new ChatOpenAI({
    modelName: 'gpt-4o-mini',
    temperature: 0,
    apiKey: process.env.OPENAI_KEY,
  }).bind({
    functions: [tool],
  });

  const chain = prompt.pipe(model);

  const lastMessage = state[state.length - 1];

  const score = await chain.invoke({
    question: state[0].content as string,
    context: lastMessage.content as string,
  });

  return [score];
}

function checkRelevance(state: BaseMessage[]) {
  console.log('---CHECK RELEVANCE---');
  const lastMessage = state[state.length - 1];
  const toolCalls = lastMessage.additional_kwargs.tool_calls;
  if (!toolCalls) {
    throw new Error('Last message was not a function message');
  }
  const parsedArgs = JSON.parse(toolCalls[0].function.arguments);

  if (parsedArgs.binaryScore === 'yes') {
    console.log('---DECISION: DOCS RELEVANT---');
    return 'yes';
  }
  console.log('---DECISION: DOCS NOT RELEVANT---');
  return 'no';
}

async function agent(state: BasePromptValueInterface | string | BaseMessageLike[]) {
  console.log('---CALL AGENT---');
  const functions = tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
  }));

  const model = new ChatOpenAI({
    modelName: 'gpt-4o-mini',
    temperature: 0,
    streaming: true,
    apiKey: process.env.OPENAI_KEY,
  }).bind({
    functions: functions,
  });

  const response = await model.invoke(state);
  // We can return just the response because it will be appended to the state.
  return [response];
}

async function retrieve(state: BaseMessage[]) {
  console.log('---EXECUTE RETRIEVAL---');
  // Based on the continue condition
  // we know the last message involves a function call.
  const lastMessage = state[state.length - 1];
  const action = {
    tool: lastMessage.additional_kwargs.function_call?.name ?? '',
    toolInput: JSON.parse(
      lastMessage.additional_kwargs.function_call?.arguments ?? '{}',
    ),
  };
  // We call the tool_executor and get back a response.
  const response = await toolExecutor.invoke(action);
  // We use the response to create a FunctionMessage.
  const functionMessage = new FunctionMessage({
    name: action.tool,
    content: response,
  });
  return [functionMessage];
}

async function rewrite(state: BaseMessage[]) {
  console.log('---TRANSFORM QUERY---');
  const question = state[0].content as string;
  const prompt = ChatPromptTemplate.fromTemplate(
    `Look at the input and try to reason about the underlying semantic intent / meaning. \n 
  Here is the initial question:
  \n ------- \n
  {question} 
  \n ------- \n
  Formulate an improved question:`,
  );

  // Grader
  const model = new ChatOpenAI({
    modelName: 'gpt-4o-mini',
    temperature: 0,
    streaming: true,
    apiKey: process.env.OPENAI_KEY,
  });
  const response = await prompt.pipe(model).invoke({ question });
  return [response];
}

async function generate(state: BaseMessage[]) {
  console.log('---GENERATE---');
  const question = state[0].content as string;
  const sendLastMessage = state[state.length - 2];

  const docs = sendLastMessage.content as string;

  const prompt = await pull('rlm/rag-prompt');

  const llm = new ChatOpenAI({
    modelName: 'gpt-4o-mini',
    temperature: 0,
    streaming: true,
    apiKey: process.env.OPENAI_KEY,
  });

  const ragChain = prompt.pipe(llm).pipe(new StringOutputParser());

  const response = await ragChain.invoke({
    context: docs,
    question,
  });

  return [new AIMessage(response)];
}

async function main() {
  await initializeTools();

  // Define a new graph
  const workflow = new MessageGraph()
    // Define the nodes which we'll cycle between.
    .addNode('agent', agent)
    .addNode('retrieve', retrieve)
    .addNode('gradeDocuments', gradeDocuments)
    .addNode('rewrite', rewrite)
    .addNode('generate', generate);

  // Call agent node to decide to retrieve or not
  workflow.addEdge(START, 'agent');

  // Decide whether to retrieve
  workflow.addConditionalEdges(
    'agent',
    // Assess agent decision
    shouldRetrieve,
  );

  workflow.addEdge('retrieve', 'gradeDocuments');

  // Edges taken after the `action` node is called.
  workflow.addConditionalEdges(
    'gradeDocuments',
    // Assess agent decision
    checkRelevance,
    {
      // Call tool node
      yes: 'generate',
      no: 'rewrite', // placeholder
    },
  );

  workflow.addEdge('generate', END);
  workflow.addEdge('rewrite', 'agent');

  // Compile
  const app = workflow.compile();

  return { app }; // Return the app
}

export { main };
