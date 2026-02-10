const fs = require('fs');

const logFile = process.argv[2] || 'debug.log';

process.stdin.on('data', (data) => {
  fs.appendFileSync(logFile, data);
  process.stdout.write(data);
});

process.stdin.on('end', () => {
  process.exit(0);
});
