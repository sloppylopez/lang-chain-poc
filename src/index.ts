import 'dotenv/config';
import * as readline from 'node:readline';
import {HumanMessage, AIMessage} from '@langchain/core/messages';
import {app3} from './agents/openai.agent';
import {FileTreeTool} from './tools/file-tree.tool';
import * as dotenv from 'dotenv';
import {conversationalQA} from './tools/code-understanding.tool';
import {CodeUnderstandingAgent} from './agents/code-understanding.agent';

dotenv.config();

async function promptUser(rl: readline.Interface, prompt: string): Promise<string> {
  return new Promise<string>((resolve) => {
    rl.question(prompt, resolve);
  });
}

interface AgentState {
  messages: (HumanMessage | AIMessage)[];
}

async function run() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const state: AgentState = {messages: []};

  try {
    while (true) {
      ////////////////
      const repoPath = 'C:\\Users\\sergi\\WebstormProjects2\\lang-chain-poc\\src\\clients';
      const agent = new CodeUnderstandingAgent(repoPath, process.env.SUPABASE_URL!, process.env.SUPABASE_PRIVATE_KEY!);
      await agent.run();

      const question1 = 'How can I initialize a ReAct agent?';
      const result = await agent.queryDocuments(question1);

      console.log(result);
      ////////////////
      const question = await promptUser(rl, 'Please enter your question: ');
      state.messages.push(new HumanMessage(question));

      try {
        await conversationalQA.initialize();
        const result = await conversationalQA.askQuestion(question);
        console.log(result);
        const answer = await app3.invoke(state, {configurable: {thread_id: '42'}});
        // state.messages = answer.messages;
        // const content = answer.messages[answer.messages.length - 1].content;
        // console.log('Answer:', content);

        // Generate the folder tree
        // const tree = new FileTreeTool();
        // console.log(tree.generateTree('C:\\Users\\sergi\\WebstormProjects2\\lang-chain-poc'));

        const continueConversation = await promptUser(rl, 'Do you want to ask anything else? (yes/no): ');
        if (continueConversation.trim().toLowerCase() !== 'yes') {
          break;
        }
      } catch (error) {
        console.error('Error:', error);
      }
    }
  } catch (error) {
    console.error('Error:', error);
  } finally {
    rl.close();
  }
}

run().then(() => {
  console.log('Done!');
});
