const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');

// Function to change directory and execute a command
function executeCommandInDirectory(directory, command) {
  // Check if the directory exists
  if (!fs.existsSync(directory)) {
    console.error(`Directory ${directory} does not exist.`);
    process.exit(1);
  }

  // Change the current working directory
  process.chdir(directory);

  // Execute the command
  exec(command, (error, stdout, stderr) => {
    if (error) {
      console.error(`Error executing command: ${error.message}`);
      console.error(`stderr: ${stderr}`);
      return;
    }
    if (stderr) {
      console.error(`stderr: ${stderr}`);
    }
    console.log(`stdout: ${stdout}`);
  });
}

//return a bash script to that contains all commands to create a loopback4 app in local called test-lb4-experiment

// Define the target directory and command
const targetDirectory = path.resolve('C:/Users/sergi/WebstormProjects2/lang-chain-poc/src/output'); // Replace with your target directory
const command2 = 'npx lb4 controller myTestApp -y';

// Execute the command in the target directory
executeCommandInDirectory(targetDirectory, command2);
