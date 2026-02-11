# Finlog CLI

Interactive CLI client for Finlog, featuring a natural language financial engine.

## Installation

### Local Development
To install the CLI globally from the source:
```bash
cd apps/cli
npm run build
npm install -g .
```

After installation, the `finlog` command will be available globally.

## Usage

### Authentication
Login via device code flow:
```bash
finlog login
```

### Interactive REPL
Start the interactive shell:
```bash
finlog
```

### Single Commands
Execute commands directly:
```bash
finlog 50 coffee
finlog list this week
finlog summary
```

## Configuration
See [CONFIG.md](./CONFIG.md) for configuration details.

## Development
- `npm run dev`: Run the CLI in development mode using `tsx`.
- `npm run build`: Compile TypeScript to JavaScript in the `dist` folder.
- `npm run lint`: Run ESLint.
- `npm run format`: Format code with Prettier.
