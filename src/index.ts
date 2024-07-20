import 'dotenv/config';
import * as readline from 'node:readline';
import {HumanMessage} from '@langchain/core/messages';
import {app3} from './agents/openai.agent';
import {FileTreeTool} from './tools/file-tree.tool';
import {FolderTreeTool} from './tools/folder-tree.tool';

async function run() {
  try {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    // Wrap rl.question in a Promise to use async/await
    const question = await new Promise((resolve) => {
      const tree = new FileTreeTool();
      console.log(tree.generateTree('C:\\Users\\sergi\\WebstormProjects2\\lang-chain-poc'));
      const treeFolderTree = new FolderTreeTool();
      console.log(treeFolderTree.generateTree('C:\\Users\\sergi\\WebstormProjects2\\lang-chain-poc'));
      rl.question('Please enter your question: ', resolve);
    }) as string;

    try {
      const answer = await app3.invoke(
        {messages: [new HumanMessage(question)]},
        {configurable: {thread_id: '42'}},
      );
      const content = answer.messages[answer.messages.length - 1].content;
      console.log('Answer:', content);
      console.log('\nFinished!!!!!!');
    } catch (error) {
      console.error('Error:', error);
    } finally {
      rl.close();
    }
  } catch (error) {
    console.error('Error:', error);
  }
}

// Call the async function and wait for it to finish
run().then(() => {
  console.log('Done!');
});
