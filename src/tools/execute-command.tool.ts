import path from 'path';
import {spawn} from 'node:child_process';

class CommandExecutor {
  private static SAFE_DIRECTORY = path.resolve('C:\\Users\\sergi\\WebstormProjects2\\experiment');
  // private static SAFE_DIRECTORY = path.resolve(__dirname, '../output');

  public static async executeCommand({command}: {command: string}): Promise<string> {
    console.log('Executing terminal command:', command);

    // Check if the command matches 'lb4 app' and concatenate '-y' if it does
    const lb4AppRegex = /^lb4\s+app\s+\S+/;
    if (lb4AppRegex.test(command)) {
      command = `${command} -y`;
    }

    // Ensure the command is within the safe directory
    const safePath = path.resolve(CommandExecutor.SAFE_DIRECTORY);
    const [cmd, ...args] = command.split(' ');
    console.log('Command to execute:', cmd, args);

    return new Promise<string>((resolve, reject) => {
      const child = spawn(cmd, args, {cwd: safePath, shell: true});

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('error', (error) => {
        console.log(`Process error: ${error.message}`);
        reject(`Process error: ${error.message}`);
      });

      child.on('close', (code) => {
        if (code !== 0) {
          console.log(`Process exited with code ${code}, stderr: ${stderr}`);
          reject(`Process exited with code ${code}, stderr: ${stderr}`);
        } else {
          console.log(`Process exited successfully, stdout: ${stdout}`);
          resolve(stdout);
        }
      });
    });
  }
}

export default CommandExecutor;
