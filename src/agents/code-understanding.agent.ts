import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { OpenAIEmbeddings } from '@langchain/openai';
import { DirectoryLoader } from 'langchain/document_loaders/fs/directory';
import { TextLoader } from 'langchain/document_loaders/fs/text';
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import { SupabaseVectorStore } from '@langchain/community/vectorstores/supabase';
import { v4 as uuidv4 } from 'uuid';

export class CodeUnderstandingAgent {
  private readonly repoPath: string;
  private readonly client: SupabaseClient;
  private vectorStore: any | undefined;
  private retriever: any | undefined;

  constructor(repoPath: string, supabaseUrl: string, supabaseKey: string) {
    this.repoPath = repoPath;
    this.client = createClient(supabaseUrl, supabaseKey);
  }

  async loadCode() {
    const loader = new DirectoryLoader(this.repoPath, {
      '.ts': (path) => new TextLoader(path),
    });
    const docs = await loader.load();

    const javascriptSplitter = RecursiveCharacterTextSplitter.fromLanguage('js', {
      chunkSize: 2000,
      chunkOverlap: 200,
    });
    const texts = await javascriptSplitter.splitDocuments(docs);

    const documentsWithIds = texts.map(text => ({
      ...text,
      id: uuidv4(),  //ORDER MATTERS!!!!, id must be last, if not it is undefined
    }));
    console.log("uuidv4:", uuidv4()); // Log documents to verify text
    console.log("Documents with IDs:", documentsWithIds); // Log documents to verify UUIDs

    return documentsWithIds;
  }

  async setupVectorStore(texts: any) {
    this.vectorStore = await SupabaseVectorStore.fromDocuments(
      texts,
      new OpenAIEmbeddings({
        apiKey: process.env.OPENAI_KEY,
      }),
      {
        client: this.client,
        tableName: 'documents',
        queryName: 'match_documents',
      }
    );

    this.retriever = this.vectorStore.asRetriever({
      searchType: 'mmr',
      searchKwargs: { fetchK: 5 },
    });
  }

  async queryDocuments(query: string) {
    if (!this.retriever) {
      throw new Error('Retriever not initialized.');
    }
    const results = await this.retriever.invoke(query);
    return results;
  }

  async run() {
    const texts = await this.loadCode();
    await this.setupVectorStore(texts);
  }
}

// Run the agent for testing
// (async () => {
//   const agent = new CodeUnderstandingAgent('/path/to/repo', 'YOUR_SUPABASE_URL', 'YOUR_SUPABASE_KEY');
//   await agent.run();
// })();
