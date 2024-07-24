import {DirectoryLoader} from 'langchain/document_loaders/fs/directory';
import {TextLoader} from 'langchain/document_loaders/fs/text';
import {RecursiveCharacterTextSplitter} from 'langchain/text_splitter';
import {createClient, SupabaseClient} from '@supabase/supabase-js';
import {OpenAIEmbeddings} from '@langchain/openai';
import {BufferMemory} from 'langchain/memory';
import {ChatOpenAI} from '@langchain/openai';
import {Runnable, RunnableSequence} from '@langchain/core/runnables';
import {formatDocumentsAsString} from 'langchain/util/document';
import {StringOutputParser} from '@langchain/core/output_parsers';
import {SupabaseVectorStore} from '@langchain/community/vectorstores/supabase';
import {
  AIMessagePromptTemplate,
  ChatPromptTemplate,
  HumanMessagePromptTemplate,
  MessagesPlaceholder,
} from '@langchain/core/prompts';
import {BaseLanguageModelInput} from '@langchain/core/dist/language_models/base';

// Define a type for the custom document structure
type CustomDocument = {
  pageContent: string;
  metadata: any;
};

// Define a type for the retrieved documents
type RetrievedDocument = {
  pageContent: string;
  metadata: any;
};

class ConversationalQA {
  private readonly repoPath: string;
  private readonly supabaseUrl: string;
  private readonly supabaseKey: string;
  private readonly client: SupabaseClient;
  private memory: BufferMemory;
  private readonly model: Runnable<BaseLanguageModelInput, Exclude<string, Error>>;
  private texts: CustomDocument[] | undefined;
  private vectorStore: SupabaseVectorStore | undefined;
  private retriever: any;
  private questionGeneratorTemplate: ChatPromptTemplate | undefined;
  private combineDocumentsPrompt: ChatPromptTemplate | undefined;
  private combineDocumentsChain: RunnableSequence | undefined;
  private conversationalQaChain: RunnableSequence | undefined;

  constructor(repoPath: string, supabaseUrl: string, supabaseKey: string) {
    this.repoPath = repoPath;
    this.supabaseUrl = supabaseUrl;
    this.supabaseKey = supabaseKey;

    if (!this.supabaseKey) throw new Error(`Expected env var SUPABASE_PRIVATE_KEY`);
    if (!this.supabaseUrl) throw new Error(`Expected env var SUPABASE_URL`);

    this.client = createClient(this.supabaseUrl, this.supabaseKey);
    this.memory = new BufferMemory({
      returnMessages: true,
      memoryKey: 'chat_history',
    });

    this.model = new ChatOpenAI({
      model: 'gpt-4o-mini',
      apiKey: process.env.OPENAI_KEY,
    }).pipe(new StringOutputParser());
  }

  async initialize() {
    const loader = new DirectoryLoader(this.repoPath, {
      '.ts': (path) => new TextLoader(path),
    });
    const docs = await loader.load();
9
    const javascriptSplitter = RecursiveCharacterTextSplitter.fromLanguage('js', {
      chunkSize: 2000,
      chunkOverlap: 200,
    });
    this.texts = await javascriptSplitter.splitDocuments(docs) ?? [];

    console.log('Loaded ', this.texts.length, ' documents.');

    this.vectorStore = await SupabaseVectorStore.fromDocuments(
      this.texts,
      new OpenAIEmbeddings({
        apiKey: process.env.OPENAI_KEY,
      }),
      {
        client: this.client,
        tableName: 'documents',
        queryName: 'match_documents',
      },
    );

    this.retriever = this.vectorStore.asRetriever({
      searchType: 'mmr',
      searchKwargs: {fetchK: 5},
    });

    this.questionGeneratorTemplate = ChatPromptTemplate.fromMessages([
      AIMessagePromptTemplate.fromTemplate(
        'Given the following conversation about a codebase and a follow up question, rephrase the follow up question to be a standalone question.',
      ),
      new MessagesPlaceholder('chat_history'),
      AIMessagePromptTemplate.fromTemplate(`Follow Up Input: {question}
      Standalone question:`),
    ]);

    this.combineDocumentsPrompt = ChatPromptTemplate.fromMessages([
      AIMessagePromptTemplate.fromTemplate(
        'Use the following pieces of context to answer the question at the end. If you don\'t know the answer, just say that you don\'t know, don\'t try to make up an answer.\n\n{context}\n\n',
      ),
      new MessagesPlaceholder('chat_history'),
      HumanMessagePromptTemplate.fromTemplate('Question: {question}'),
    ]);

    this.combineDocumentsChain = RunnableSequence.from([
      {
        question: (output: string) => output,
        chat_history: async () => {
          const {chat_history} = await this.memory.loadMemoryVariables({});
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
        question: (i: {question: string}) => i.question,
        chat_history: async () => {
          const {chat_history} = await this.memory.loadMemoryVariables({});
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
    const result = await this.conversationalQaChain?.invoke({question});

    await this.memory.saveContext(
      {input: question},
      {output: result},
    );

    return result;
  }
}

// Usage
const REPO_PATH = 'C:\\Users\\sergi\\WebstormProjects2\\lang-chain-poc\\src\\clients';
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_PRIVATE_KEY = process.env.SUPABASE_PRIVATE_KEY;

export const conversationalQA = new ConversationalQA(REPO_PATH, SUPABASE_URL ?? '', SUPABASE_PRIVATE_KEY ?? '');

// (async () => {
//   await conversationalQA.initialize();
//   const question = 'How can I initialize a ReAct agent?';
//   const result = await conversationalQA.askQuestion(question);
//   console.log(result);
// })();
