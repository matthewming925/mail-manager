import { createLogger } from '@mail-manager/shared';

const logger = createLogger('worker');

async function main() {
  logger.info('Worker starting...');
  // Worker connects to Temporal and runs email processing workflows
  // In production, this would:
  // 1. Connect to Temporal using @temporalio/client
  // 2. Spin up Temporal workers using @temporalio/worker
  // 3. Register workflow and activity handlers
  // 4. Start polling for tasks
  logger.info('Worker ready. Connect to Temporal at:', process.env.TEMPORAL_HOST);
}

main().catch((err) => {
  logger.error(err);
  process.exit(1);
});
