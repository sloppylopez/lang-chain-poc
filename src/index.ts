import 'dotenv/config';
import * as readline from 'node:readline';
import {ConversationalQA} from './tools/code-understanding.tool';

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

  try {
    process.env.OPENAI_API_KEY = process.env.OPENAI_KEY!;

    const repoPath = 'C:\\Users\\sergi\\WebstormProjects2\\lang-chain-poc\\src\\clients';
    const conversationalQA = new ConversationalQA(repoPath);

    await conversationalQA.initialize();

    while (true) {
      const question = await promptUser(rl, 'Please enter your question: ');

      try {
        const result = await conversationalQA.askQuestion(question);
        console.log('Answer:', result);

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
