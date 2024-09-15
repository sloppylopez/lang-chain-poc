import { z } from 'zod';
import path from 'path';
import { spawn } from 'node:child_process';
import { DynamicStructuredTool } from '@langchain/core/tools';
import * as fs from 'fs/promises';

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
