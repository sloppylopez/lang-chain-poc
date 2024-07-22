import 'dotenv/config';
import * as readline from 'node:readline';
import {HumanMessage} from '@langchain/core/messages';
import {app3} from './agents/openai.agent';
import {FileTreeTool} from './tools/file-tree.tool';
import {CodeUnderstandingAgent} from './agents/code-understanding.agent';
import * as dotenv from 'dotenv';
dotenv.config();
async function run() {
  try {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    // const repoPath = 'C:\\Users\\sergi\\WebstormProjects2\\lang-chain-poc\\src\\agents';

    // const agent = new CodeUnderstandingAgent(repoPath);
    // await agent.run();

    // Wrap rl.question in a Promise to use async/await
    const question = await new Promise<string>((resolve) => {
      rl.question('Please enter your question: ', resolve);
    });
    // const result = await agent.queryDocuments(question);
    // console.log(JSON.stringify(result));
    // Call the tool with the desired root directory
    try {
      // const result = await folderTreeTool.run({
      //   rootDir: '/relative/path/from/safe/directory',
      // });
      //
      // console.log('Generated folder tree:', result);
      const answer = await app3.invoke(
        {messages: [new HumanMessage(question)]},
        {configurable: {thread_id: '42'}},
      );
      // Generate the folder tree
      const tree = new FileTreeTool();
      console.log(tree.generateTree('C:\\Users\\sergi\\WebstormProjects2\\lang-chain-poc'));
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
