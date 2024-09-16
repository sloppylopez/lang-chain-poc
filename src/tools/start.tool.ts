import { z } from 'zod';
import path from 'path';
import { spawn, ChildProcess } from 'node:child_process';
import { DynamicStructuredTool } from '@langchain/core/tools';
import * as fs from 'fs/promises';
import { exec } from 'node:child_process';

const SAFE_DIRECTORY = path.resolve('C:\\Users\\sergi\\WebstormProjects2\\experiment');

async function detectProjectType(directory: string): Promise<'node' | 'gradle'> {
  const files = await fs.readdir(directory);

  if (files.includes('package.json')) {
    return 'node';
  } else if (files.includes('build.gradle') || files.includes('build.gradle.kts')) {
    return 'gradle';
  } else {
    throw new Error('Unsupported or unknown project type.');
  }
}

async function killProcessUsingPort(port: number): Promise<void> {
  // Try killing the process on Windows
  const killWindowsProcess = () => {
    return new Promise<void>((resolve, reject) => {
      exec(`for /F "tokens=5" %a in ('netstat -ano ^| findstr :${port}') do taskkill /PID %a /F`, (error, stdout, stderr) => {
        if (error) {
          reject(`Failed to kill process on port ${port} using Windows commands: ${stderr}`);
        } else {
          resolve();
        }
      });
    });
  };

  // Try killing the process on Linux/Mac
  const killUnixProcess = () => {
    return new Promise<void>((resolve, reject) => {
      exec(`lsof -ti:${port} | xargs kill -9`, (error, stdout, stderr) => {
        if (error) {
          reject(`Failed to kill process on port ${port} using Unix/Linux/Mac commands: ${stderr}`);
        } else {
          resolve();
        }
      });
    });
  };

  try {
    await killWindowsProcess();
  } catch (windowsError) {
    console.warn(windowsError);
    console.log('Attempting to kill the process using Unix/Linux/Mac commands...');
    try {
      await killUnixProcess();
    } catch (unixError) {
      throw new Error(`Failed to kill the process on port ${port}. Both Windows and Unix/Linux/Mac commands failed.`);
    }
  }
}

async function startProject({
                              directory,
                            }: {
  directory: string;
}): Promise<string> {
  try {
    // Resolve the directory to the safe directory
    const safePath = path.resolve(SAFE_DIRECTORY, directory);

    // Ensure the resolved path starts with the safe directory
    if (!safePath.startsWith(SAFE_DIRECTORY)) {
      return `Error: Attempt to operate outside of the safe directory ${SAFE_DIRECTORY}`;
    }

    const projectType = await detectProjectType(safePath);

    let startCommand: string;
    let startArgs: string[];
    let port = 3000; // Assume the port to check. Adjust as needed.

    switch (projectType) {
      case 'node':
        startCommand = 'npm';
        startArgs = ['start'];
        break;
      case 'gradle':
        startCommand = './gradlew';
        startArgs = ['run'];
        break;
      default:
        throw new Error('Unsupported project type.');
    }

    // Check and kill any process using the port
    await killProcessUsingPort(port);

    console.log(`Starting project using command: ${startCommand} ${startArgs.join(' ')}`);

    return await new Promise<string>((resolve, reject) => {
      const child = spawn(startCommand, startArgs, {
        cwd: safePath,
        shell: true,
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('error', (error) => {
        reject(`Process error: ${error.message}`);
      });

      child.on('close', (code) => {
        if (code !== 0) {
          reject(`Start failed with code ${code}: ${stderr}`);
        } else {
          resolve(`Project started successfully for ${projectType} project.\n${stdout}`);
        }
      });
    });
  } catch (error: unknown) {
    if (error instanceof Error) {
      return `Error during start process: ${error.message}`;
    } else {
      return 'Error during start process: unknown error';
    }
  }
}

const startProjectSchema = z.object({
  directory: z.string().describe('Directory where the project should be started.'),
});

const startProjectTool = new DynamicStructuredTool({
  name: 'startProjectTool',
  description: 'Attempts to start Node.js or Java (Gradle) projects and passes any errors back to the agent.',
  schema: startProjectSchema,
  func: startProject,
});

export default startProjectTool;
