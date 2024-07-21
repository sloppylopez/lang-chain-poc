import { DirectoryLoader } from "langchain/document_loaders/fs/directory";
import { TextLoader } from "langchain/document_loaders/fs/text";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";

class CodeLoaderTool {
  private readonly repoPath: string;

  constructor(repoPath: string) {
    this.repoPath = repoPath;
  }

  async loadCode() {
    const loader = new DirectoryLoader(this.repoPath, {
      ".ts": (path) => new TextLoader(path),
    });
    const docs = await loader.load();

    const javascriptSplitter = RecursiveCharacterTextSplitter.fromLanguage("js", {
      chunkSize: 2000,
      chunkOverlap: 200,
    });
    const texts = await javascriptSplitter.splitDocuments(docs);

    return texts;
  }
}

//Example Usage
// (async () => {
//   const repoPath = "https://github.com/sloppylopez/MoneyPenny-VD.git";
//   const codeLoader = new CodeLoaderTool(repoPath);
//   const texts = await codeLoader.loadCode();
//
//   console.log(texts);
// })();
