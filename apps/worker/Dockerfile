{
  "name": "@mail-manager/worker",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc --noEmit && tsc -p tsconfig.build.json",
    "start": "node dist/index.js"
  },
  "dependencies": {
    "@mail-manager/db": "workspace:*",
    "@mail-manager/schemas": "workspace:*",
    "@mail-manager/shared": "workspace:*",
    "@mail-manager/email": "workspace:*",
    "@mail-manager/calendar": "workspace:*",
    "@mail-manager/prompts": "workspace:*",
    "@mail-manager/agent": "workspace:*",
    "@temporalio/client": "^1.22.4",
    "@temporalio/worker": "^1.22.4",
    "@temporalio/workflow": "^1.22.4",
    "pino": "^8.19.0",
    "pino-pretty": "^10.3.0",
    "dotenv": "^16.4.0"
  },
  "devDependencies": {
    "@types/node": "^20.11.0",
    "tsx": "^4.7.0",
    "typescript": "^5.4.0"
  }
}
