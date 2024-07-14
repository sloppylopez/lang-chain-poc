import 'dotenv/config';
import {ChatOpenAI} from '@langchain/openai';
import {StringOutputParser} from '@langchain/core/output_parsers';
import {ChatPromptTemplate} from '@langchain/core/prompts';

const systemTemplate = 'Translate the following into {language}:';

const promptTemplate = ChatPromptTemplate.fromMessages([
  ['system', systemTemplate],
  ['user', '{text}'],
]);

const parser = new StringOutputParser();

const model =
  new ChatOpenAI({model: 'gpt-4', apiKey: process.env.OPENAI_KEY});

const chain = promptTemplate.pipe(model).pipe(parser);
const content = await chain.invoke({language: 'italian', text: 'hi'});

console.log(content);