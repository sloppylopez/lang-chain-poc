import { OpenAIEmbeddings } from '@langchain/openai';
import { DirectoryLoader } from 'langchain/document_loaders/fs/directory';
import { TextLoader } from 'langchain/document_loaders/fs/text';
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import { MemoryVectorStore } from "langchain/vectorstores/memory";
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config();

export class CodeUnderstandingAgent {
  private readonly repoPath: string;
  private readonly ignoredFolders: Set<string>;
  private vectorStore: MemoryVectorStore | undefined;
  private retriever: any | undefined;
  private readonly apiKey: string;

  constructor(repoPath: string) {
    this.repoPath = repoPath;
    this.ignoredFolders = new Set([
      'node_modules',
      '.git',
      'dist',
      'build',
      '.cache',
      'out',
      '.idea',
      '.vscode',
      '.DS_Store'
    ]);
    this.apiKey = process.env.OPENAI_KEY || '';
    if (!this.apiKey) {
      throw new Error('OpenAI API key is missing. Please set it in the .env file.');
    }
  }

  private shouldIgnore(filePath: string): boolean {
    for (const folder of this.ignoredFolders) {
      if (filePath.includes(`/${folder}/`) || filePath.endsWith(`/${folder}`)) {
        return true;
      }
    }
    return false;
  }

  private async loadFiles(): Promise<string[]> {
    const files: string[] = [];

    const readDir = async (dir: string) => {
      const entries = await fs.promises.readdir(dir, { withFileTypes: true });

      for (const entry of entries) {
        const entryPath = path.join(dir, entry.name);

        if (entry.isDirectory()) {
          if (!this.shouldIgnore(entryPath)) {
            await readDir(entryPath);
          }
        } else if (entry.isFile() && entry.name.endsWith('.ts')) {
          if (!this.shouldIgnore(entryPath)) {
            files.push(entryPath);
          }
        }
      }
    };

    await readDir(this.repoPath);
    return files;
  }

  async loadCode() {
    const filePaths = await this.loadFiles();
    const loaders = filePaths.map(filePath => new TextLoader(filePath));
    const docs = await Promise.all(loaders.map(loader => loader.load()));

    const javascriptSplitter = RecursiveCharacterTextSplitter.fromLanguage('js', {
      chunkSize: 2000,
      chunkOverlap: 200,
    });

    const texts = await javascriptSplitter.splitDocuments(docs.flat());
    return texts;
  }

  async setupVectorStore(texts: any) {
    const embeddings = new OpenAIEmbeddings({
      apiKey: this.apiKey // Pass the API key here
    });
    this.vectorStore = new MemoryVectorStore(embeddings);
    await this.vectorStore.addDocuments(texts);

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
