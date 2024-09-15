import { DirectoryLoader } from 'langchain/document_loaders/fs/directory';
import { TextLoader } from 'langchain/document_loaders/fs/text';
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import { OpenAIEmbeddings } from '@langchain/openai';
import { BufferMemory } from 'langchain/memory';
import { ChatOpenAI } from '@langchain/openai';
import { Runnable, RunnableSequence } from '@langchain/core/runnables';
import { formatDocumentsAsString } from 'langchain/util/document';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { MemoryVectorStore } from 'langchain/vectorstores/memory';
import {
  AIMessagePromptTemplate,
  ChatPromptTemplate,
  HumanMessagePromptTemplate,
  MessagesPlaceholder,
} from '@langchain/core/prompts';
import { BaseLanguageModelInput } from '@langchain/core/dist/language_models/base';

type CustomDocument = {
  pageContent: string;
  metadata: any;
};

type RetrievedDocument = {
  pageContent: string;
  metadata: any;
};

export class ConversationalQA {
  private readonly repoPath: string;
  private memory: BufferMemory;
  private readonly model: Runnable<BaseLanguageModelInput, Exclude<string, Error>>;
  private texts: CustomDocument[] | undefined;
  private vectorStore: MemoryVectorStore | undefined;
  private retriever: any;
  private questionGeneratorTemplate: ChatPromptTemplate | undefined;
  private combineDocumentsPrompt: ChatPromptTemplate | undefined;
  private combineDocumentsChain: RunnableSequence | undefined;
  private conversationalQaChain: RunnableSequence | undefined;

  constructor(repoPath: string) {
    this.repoPath = repoPath;

    this.memory = new BufferMemory({
      returnMessages: true,
      memoryKey: 'chat_history',
    });

    this.model = new ChatOpenAI({
      model: 'gpt-3.5-turbo', // Use an available model
      apiKey: process.env.OPENAI_KEY,
    }).pipe(new StringOutputParser());
  }

  async initialize() {
    const loader = new DirectoryLoader(this.repoPath, {
      '.ts': (path) => new TextLoader(path),
      '.js': (path) => new TextLoader(path), // Include JavaScript files if needed
    });
    const docs = await loader.load();

    const javascriptSplitter = RecursiveCharacterTextSplitter.fromLanguage('js', {
      chunkSize: 2000,
      chunkOverlap: 200,
    });
    this.texts = (await javascriptSplitter.splitDocuments(docs)) ?? [];

    console.log('Loaded ', this.texts.length, ' documents.');

    this.vectorStore = await MemoryVectorStore.fromDocuments(
      this.texts,
      new OpenAIEmbeddings({
        apiKey: process.env.OPENAI_KEY,
      })
    );

    this.retriever = this.vectorStore.asRetriever();

    this.questionGeneratorTemplate = ChatPromptTemplate.fromMessages([
      AIMessagePromptTemplate.fromTemplate(
        'Given the following conversation about a codebase and a follow-up question, rephrase the follow-up question to be a standalone question.'
      ),
      new MessagesPlaceholder('chat_history'),
      AIMessagePromptTemplate.fromTemplate(`Follow Up Input: {question}\nStandalone question:`),
    ]);

    this.combineDocumentsPrompt = ChatPromptTemplate.fromMessages([
      AIMessagePromptTemplate.fromTemplate(
        "Use the following pieces of context to answer the question at the end. If you don't know the answer, just say that you don't know; don't try to make up an answer.\n\n{context}\n\n"
      ),
      new MessagesPlaceholder('chat_history'),
      HumanMessagePromptTemplate.fromTemplate('Question: {question}'),
    ]);

    this.combineDocumentsChain = RunnableSequence.from([
      {
        question: (output: string) => output,
        chat_history: async () => {
          const { chat_history } = await this.memory.loadMemoryVariables({});
          return chat_history;
        },
        context: async (output: string) => {
          const relevantDocs = await this.retriever.getRelevantDocuments(output);
          return formatDocumentsAsString(relevantDocs as RetrievedDocument[]);
        },
      },
      this.combineDocumentsPrompt,
      this.model,
      new StringOutputParser(),
    ]);

    this.conversationalQaChain = RunnableSequence.from([
      {
        question: (i: { question: string }) => i.question,
        chat_history: async () => {
          const { chat_history } = await this.memory.loadMemoryVariables({});
          return chat_history;
        },
      },
      this.questionGeneratorTemplate,
      this.model,
      new StringOutputParser(),
      this.combineDocumentsChain,
    ]);
  }

  async askQuestion(question: string) {
    const result = await this.conversationalQaChain?.invoke({ question });

    await this.memory.saveContext({ input: question }, { output: result });

    return result;
  }
}
