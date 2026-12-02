const { homedir } = require('node:os');
const { join } = require('node:path');

function preferenceDirectory() {
  return join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'PrismChatGPT');
}

module.exports = { preferenceDirectory };
