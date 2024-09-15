import { HumanMessage } from "@langchain/core/messages";
import { main } from '../edges/retriever.edges';

export async function runRetrieverAgent() {
  const { app } = await main(); // Initialize the tools and workflow and get the app

  const inputs = [
    new HumanMessage(
      "What are the types of agent memory based on Lilian Weng's blog post?",
    ),
  ];

  let finalState;
  for await (const output of await app.stream(inputs)) {
    for (const [key, value] of Object.entries(output)) {
      console.log(`Output from node: '${key}'`);
      // Optionally log the output
      // console.log("---");
      // console.log(JSON.stringify(value, null, 2));
      finalState = value;
    }
    console.log("\n---\n");
  }

  console.log(JSON.stringify(finalState, null, 2));
}