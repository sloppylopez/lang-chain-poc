import 'dotenv/config';
import {askQuestion} from './agents/llama3agent';
import * as readline from 'node:readline';
import {app} from './agents/anthropic.agent';
import {HumanMessage} from '@langchain/core/messages';
import {app2} from './agents/llama3.agent';
import {app3} from './agents/openai.agent';

// Define an async function to use await
async function run() {
  try {

// Use the Runnable
    const finalState0 = await app3.invoke(
      {messages: [new HumanMessage('what is the weather in sf')]},
      {configurable: {thread_id: '42'}},
    );
    console.log(finalState0.messages[finalState0.messages.length - 1].content);
    ///////////////////////
// Use the Runnable
//     const finalState1 = await app2.invoke(
//       {messages: [new HumanMessage('what is the weather in sf')]},
//       {configurable: {thread_id: '42'}},
//     );
//     console.log(finalState1.messages?.[finalState1.messages.length - 1]?.content);
//
//     //////////////////////
//     // Use the Runnable
//     const finalState = await app.invoke(
//       {messages: [new HumanMessage('what is the weather in sf')]},
//       {configurable: {thread_id: '42'}},
//     );
//     console.log(finalState.messages[finalState.messages.length - 1].content);
//     //////////////////////////////////////
//
//     // Create an interface for reading input from the console
//     const rl = readline.createInterface({
//       input: process.stdin,
//       output: process.stdout,
//     });
//
//     // Ask the user to input a question
//     rl.question('Please enter your question: ', async (question) => {
//       try {
//         const answer = await askQuestion(question);
//         console.log('Answer:', answer);
//         console.log('\nFinished!!!!!!');
//       } catch (error) {
//         console.error('Error:', error);
//       } finally {
//         rl.close();
//       }
//     });
  } catch (error) {
    console.error('Error:', error);
  }
}

// Call the async function
run().then(() => {
  console.log('Done!');
});
