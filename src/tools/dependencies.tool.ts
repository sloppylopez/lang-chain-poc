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

async function checkAndInstallDependencies({
                                             dependencies,
                                             directory,
                                           }: {
  dependencies: string[];
  directory: string;
}): Promise<string> {
  try {
    // Resolve the directory to the safe directory
    let safePath = path.resolve(SAFE_DIRECTORY, directory);

    // Ensure the resolved path starts with the safe directory
    if (!safePath.startsWith(SAFE_DIRECTORY)) {
      return `Error: Attempt to operate outside of the safe directory ${SAFE_DIRECTORY}`;
    }

    const projectType = await detectProjectType(safePath);

    let installCommand: string;
    let installArgs: string[];

    if (projectType === 'node') {
      installCommand = 'npm';
      installArgs = ['install', ...dependencies];
    } else if (projectType === 'gradle') {
      installCommand = './gradlew';
      installArgs = dependencies.map(dep => `implementation '${dep}'`);
    } else {
      throw new Error('Unsupported project type for dependency installation.');
    }

    console.log(`Installing dependencies using command: ${installCommand} ${installArgs.join(' ')}`);

    return await new Promise<string>((resolve, reject) => {
      const child = spawn(installCommand!, installArgs, {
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
          reject(`Process exited with code ${code}: ${stderr}`);
        } else {
          resolve(`Installed missing dependencies for ${projectType}: ${dependencies.join(', ')}\n${stdout}`);
        }
      });
    });
  } catch (error: unknown) {
    if (error instanceof Error) {
      return `Error checking or installing dependencies: ${error.message}`;
    } else {
      return `Error checking or installing dependencies: unknown error`;
    }
  }
}

const checkAndInstallDependenciesSchema = z.object({
  dependencies: z.array(z.string()).describe('List of dependencies to check and install if missing.'),
  directory: z.string().describe('Directory where the dependencies should be checked and installed.'),
});

const checkAndInstallDependenciesTool = new DynamicStructuredTool({
  name: 'checkAndInstallDependenciesTool',
  description: 'Detects if the project is Node.js or Java (Gradle) and installs any missing dependencies accordingly.',
  schema: checkAndInstallDependenciesSchema,
  func: checkAndInstallDependencies,
});

export default checkAndInstallDependenciesTool;
