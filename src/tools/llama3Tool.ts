import {callLlama3} from '../clients/llama3Client';

export class Llama3Tool {
  private readonly localUrl: any;

  constructor(localUrl: string) {
    this.localUrl = localUrl;
  }

  async callTool(input: string) {
    const payload = {
      model: 'llama3',
      prompt: input,
    };

    try {
      return await callLlama3(this.localUrl, payload);
    } catch (error) {
      console.error('Error in Llama3Tool:', error);
      throw error;
    }
  }
}