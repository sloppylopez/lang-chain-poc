import {createClient, SupabaseClient} from '@supabase/supabase-js';
import {OpenAIEmbeddings} from '@langchain/openai';
import {DirectoryLoader} from 'langchain/document_loaders/fs/directory';
import {TextLoader} from 'langchain/document_loaders/fs/text';
import {RecursiveCharacterTextSplitter} from 'langchain/text_splitter';
import {SupabaseVectorStore} from '@langchain/community/vectorstores/supabase';
import {VectorStoreRetriever} from '@langchain/core/vectorstores';

class CodeUnderstandingAgent {
  private readonly repoPath: string;
  private readonly client: SupabaseClient;
  private vectorStore: SupabaseVectorStore | undefined;
  private retriever: VectorStoreRetriever | undefined;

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

    return texts;
  }

  async setupVectorStore(texts: any) {
    this.vectorStore = await SupabaseVectorStore.fromDocuments(texts, new OpenAIEmbeddings(), {
      client: this.client,
      tableName: 'documents',
      queryName: 'match_documents',
    });

    this.retriever = this.vectorStore.asRetriever({
      searchType: 'mmr',
      searchKwargs: {fetchK: 5},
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

// (async () => {
//   const repoPath = 'https://github.com/sloppylopez/MoneyPenny-VD';
//   const supabaseUrl = process.env.SUPABASE_URL!;
//   const supabaseKey = process.env.SUPABASE_PRIVATE_KEY!;
//
//   const agent = new CodeUnderstandingAgent(repoPath, supabaseUrl, supabaseKey);
//   await agent.run();
//
//   const question = 'How can I initialize a ReAct agent?';
//   const result = await agent.queryDocuments(question);
//
//   console.log(result);
// })();
