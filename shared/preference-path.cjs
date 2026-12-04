const { homedir } = require('node:os');
const { join } = require('node:path');

function preferenceDirectory(windowsEdition = false) {
  return join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'),
    windowsEdition ? 'PrismChatGPTWindows' : 'PrismChatGPT');
}

module.exports = { preferenceDirectory };
