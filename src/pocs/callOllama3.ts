import axios from 'axios';
import {Writable} from 'stream';

async function callLlama3(localUrl: string, payload: object) {
  let output = '';

  try {
    const response = await axios.post(localUrl, payload, {
      headers: {
        'Content-Type': 'application/json',
      },
      responseType: 'stream',
    });

    return new Promise((resolve, reject) => {
      response.data.pipe(new Writable({
        write(chunk, encoding, callback) {
          const chunkData = chunk.toString().split('\n').filter((line: any) => line);
          for (let data of chunkData) {
            const jsonData = JSON.parse(data);
            process.stdout.write(jsonData.response); // Typewriter effect
            output += jsonData.response;
            if (jsonData.done) {
              resolve(output);
              return;
            }
          }
          callback();
        },
      }));

      response.data.on('end', () => resolve(output));
      response.data.on('error', (error: object) => reject(error));
    });
  } catch (error) {
    console.error('Error calling Llama3:', error);
    throw error;
  }
}

const localUrl = 'http://localhost:11434/api/generate';

export async function askQuestion(question: string): Promise<string> {
  const payload = {
    model: 'llama3',
    prompt: question,
  };

  try {
    const answer = await callLlama3(localUrl, payload);
    console.log('\nAnswer Complete:', answer);
    return answer as string;
  } catch (error) {
    console.error('Error getting the answer:', error);
  }
  return '';
}

// const question = 'How can i create a loopback 4 project in my local machine?';
// askQuestion(question);
