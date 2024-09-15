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

async function checkIfProjectBuilds({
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

    let buildCommand: string;
    let buildArgs: string[];

    switch (projectType) {
      case 'node':
        buildCommand = 'npm';
        buildArgs = ['run', 'build'];
        break;
      case 'gradle':
        buildCommand = './gradlew';
        buildArgs = ['build'];
        break;
      default:
        throw new Error('Unsupported project type.');
    }

    console.log(`Building project using command: ${buildCommand} ${buildArgs.join(' ')}`);

    return await new Promise<string>((resolve, reject) => {
      const child = spawn(buildCommand, buildArgs, {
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
          reject(`Build failed with code ${code}: ${stderr}`);
        } else {
          resolve(`Build succeeded for ${projectType} project.\n${stdout}`);
        }
      });
    });
  } catch (error: unknown) {
    if (error instanceof Error) {
      return `Error during build process: ${error.message}`;
    } else {
      return 'Error during build process: unknown error';
    }
  }
}

const checkIfProjectBuildsSchema = z.object({
  directory: z.string().describe('Directory where the project should be built.'),
});

const checkIfProjectBuildsTool = new DynamicStructuredTool({
  name: 'checkIfProjectBuildsTool',
  description: 'Checks if Node.js or Java (Gradle) projects build successfully and passes any errors back to the agent.',
  schema: checkIfProjectBuildsSchema,
  func: checkIfProjectBuilds,
});

export default checkIfProjectBuildsTool;
