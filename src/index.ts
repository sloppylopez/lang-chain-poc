// src/index.ts

import 'dotenv/config';
import * as readline from 'readline';
import { HumanMessage } from '@langchain/core/messages';
import { v4 as uuidv4 } from 'uuid';
import {app3} from './agents/agent'; // Import uuid for generating thread IDs

interface AgentState {
  messages: HumanMessage[];
}

async function promptUser(rl: readline.Interface, prompt: string): Promise<string> {
  return new Promise<string>((resolve) => {
    rl.question(prompt, resolve);
  });
}

async function run() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const state: AgentState = { messages: [] };

  // Generate a unique thread_id for this session
  const threadId = uuidv4();

  try {
    while (true) {
      // const question = await promptUser(rl, 'Please enter your question: ');
      const question = 'Create an express node app in local';
      try {
        state.messages.push(new HumanMessage(question));

        // Invoke the agent with the updated state and thread_id
        const agentResult = await app3.invoke(state, {
          configurable: { thread_id: threadId },
        });

        // Display the agent's responses
        agentResult.messages.forEach((message: { content: any; }) => {
          console.log(message.content);
        });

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
