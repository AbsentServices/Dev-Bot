const fs = require('node:fs');
const path = require('node:path');

function getCommandFiles(dirPath, arrayOfFiles = []) {
  if (!fs.existsSync(dirPath)) return arrayOfFiles;

  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      getCommandFiles(fullPath, arrayOfFiles);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      arrayOfFiles.push(fullPath);
    }
  }

  return arrayOfFiles;
}

module.exports = getCommandFiles;