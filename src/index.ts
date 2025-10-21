import 'dotenv/config';
import * as readline from 'readline';
import {AIMessage, HumanMessage, SystemMessage, ToolMessage} from '@langchain/core/messages';
import {v4 as uuidv4} from 'uuid';
import {app3} from './agents/agent'; // Import uuid for generating thread IDs

interface AgentState {
  messages: HumanMessage[];
}

async function promptUser(rl: readline.Interface, prompt: string): Promise<string> {
  return new Promise<string>((resolve) => {
    rl.question(prompt, resolve);
  });
}

// Function to remove repeated messages based on the content
function removeDuplicateMessages(messages: (HumanMessage | AIMessage | SystemMessage | ToolMessage)[]): (HumanMessage | AIMessage | SystemMessage | ToolMessage)[] {
  const seenMessages = new Set<string>();
  return messages.filter((message) => {
    // Ensure message is defined and has a content property
    if (message && typeof message.content === 'string') {
      if (seenMessages.has(message.content)) {
        return false;
      } else {
        seenMessages.add(message.content);
        return true;
      }
    }
    return false; // Exclude messages that do not meet the criteria
  });
}

async function run() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const state: AgentState = {messages: []};

  // Generate a unique thread_id for this session
  const threadId = uuidv4();

  try {
    while (true) {
      let question = await new Promise<string>((resolve) => {
        rl.question('Please enter your question: ', resolve);
      });
      if (question.trim().toLowerCase() === 'exit') {
        break;
      }
      if (!question) {
        question = 'Create a express node app that returns pi value to 10 decimal places.';
      }
      try {
        state.messages.push(new HumanMessage(question));

        // Invoke the agent with the updated state and thread_id
        const agentResult = await app3.invoke(state, {
          configurable: {thread_id: threadId},
        });

        // Remove duplicates from agentResult.messages TODO this should ntbe reuiqred, messages should be unique and handled properly
        const uniqueMessages = removeDuplicateMessages(agentResult.messages);

        // Display the agent's responses
        uniqueMessages.forEach((message) => {
          console.log(message.content);
        });

        const continueConversation = await promptUser(rl, 'Do you want to ask anything else? (yes/no): ');
        if (continueConversation.trim().toLowerCase() === 'no') {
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
