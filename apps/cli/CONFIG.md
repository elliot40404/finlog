# Finlog CLI Configuration

The Finlog CLI can be configured using the `config` command.

## Commands

### Set API URL
Sets the backend API URL for the CLI.
```bash
finlog config set-url <url>
```
Example:
```bash
finlog config set-url http://localhost:8787
```

### Reset Configuration
Clears all local configuration, including the API URL and authentication tokens.
```bash
finlog config reset
```

## Environment Variables

You can also override the configured API URL using the `FINLOG_API_URL` environment variable.

```bash
FINLOG_API_URL=https://api.finlog.com finlog list
```

## Storage
Configuration is stored locally using the `conf` package. The storage location depends on your operating system (e.g., `%AppData%` on Windows, `~/.config` on Linux).
