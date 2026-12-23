import './config/blockProdDotenv'; // must stay first: runs before @prisma/client loads
import { initErrorTracking, captureError, flushErrorTracking } from './config/errorTracking';
initErrorTracking();
import http from 'http';
import { app } from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { closeRedis, pingRedis, REDIS_IS_TLS, REDIS_HOST } from './config/redis';
import { logger } from './utils/logger';
import { registerSubscriptionLifecycleJob } from './queues/billingQueue';
import { startHolidaySyncJob, stopHolidaySyncJob } from './modules/holidays/holiday.scheduler';
import { startFeeOverdueJob, stopFeeOverdueJob } from './modules/fees/overdue/overdue.scheduler';
import { startLibraryOverdueJob, stopLibraryOverdueJob } from './modules/library/library.scheduler';
import { startReportScheduleJob, stopReportScheduleJob } from './modules/reports/reportSchedule.scheduler';
import { startDataExportJob, stopDataExportJob } from './modules/data-export/dataExport.scheduler';
import { startDomainCheckJob, stopDomainCheckJob } from './modules/sites/sites.scheduler';
import { startEmailDeferredRetryJob, stopEmailDeferredRetryJob } from './modules/email/scheduler';
import { startCrmDigestJob, stopCrmDigestJob } from './modules/crm/crm.scheduler';
import { startTrashPurgeJob, stopTrashPurgeJob } from './modules/trash/trash.scheduler';
import { startFileCleanupJob, stopFileCleanupJob } from './modules/files/files.scheduler'; // T16
import { startFeeDuesRefreshJob, stopFeeDuesRefreshJob } from './modules/fee-dues/dues.scheduler'; // P4
import { startPlatformBillingJob, stopPlatformBillingJob } from './modules/platformBilling/platformBilling.scheduler';
import { describeGatewayModes } from './modules/fees/gateways/config';
import { currentTransportMode } from './modules/email/transport';
import { describeSmsMode } from './utils/sms.service';
import { startSmsStatusPollJob, stopSmsStatusPollJob } from './modules/sms-credits/smsCredits.scheduler';
import { startAppointmentReminderJob, stopAppointmentReminderJob } from './modules/appointments/appointments.scheduler'; // T9
import { startCoachingReminderJob, stopCoachingReminderJob } from './modules/coaching/coaching.scheduler'; // coaching instalment SMS
import { startFeeRecoveryJob, stopFeeRecoveryJob } from './modules/ai/feeRecovery.scheduler'; // ai-fee-recovery auto-prepare

const server = http.createServer(app);

// BullMQ workers start polling Redis as soon as their module is imported, so
// they are loaded on demand — only when background jobs are enabled.
let workers: Array<{ close(): Promise<void> }> = [];

async function startWorkers() {
  const [{ feeReminderWorker }, { billingWorker }, { notificationWorker }] = await Promise.all([
    import('./queues/reminderWorker'),
    import('./queues/billingWorker'),
    import('./queues/notificationWorker'),
  ]);
  workers = [feeReminderWorker, billingWorker, notificationWorker];
  logger.info('BullMQ workers registered: feeReminders, subscriptionBilling, notifications');
}

function startSchedulers() {
  // Keeps government holidays in step with the published Bangladesh
  // holiday calendar (next year's list, moon-sighting date changes).
  startHolidaySyncJob();
  // Daily: mark past-due UNPAID/PARTIAL invoices OVERDUE (in-process, Redis-independent).
  startFeeOverdueJob();
  // Daily: mark past-due library loans OVERDUE (in-process, Redis-independent).
  startLibraryOverdueJob();
  // Every 5 min: email due scheduled reports (demo/log-only when SMTP is not configured).
  startReportScheduleJob();
  // Builds requested tenant data exports and deletes expired ones.
  startDataExportJob();
  // Re-checks pending custom domains every 10 min; runs scheduled page publishes every minute.
  startDomainCheckJob();
  // Retries P1/P2 emails deferred by the daily Brevo budget once it resets at UTC midnight.
  startEmailDeferredRetryJob();
  // T4: daily 07:00 (Dhaka) digest of each staff member's due/overdue CRM tasks.
  startCrmDigestJob();
  // T5: daily permanent delete of trash items older than 30 days (audit-logged).
  startTrashPurgeJob();
  // T16: daily removal of abandoned uploads (24 h) and deleted files (30 days).
  startFileCleanupJob();
  // P4: nightly refresh of cached student dues (restriction checks), ~02:00 Dhaka.
  startFeeDuesRefreshJob();
  // P1: platform billing — monthly invoices on the 1st (Dhaka), overdue
  // marking, and 09:00 reminders to schools via PeopleNIT's SMS/email.
  startPlatformBillingJob();
  // P5: every 15 min, poll SMS delivery status from providers that have a status API.
  startSmsStatusPollJob();
  // T9: every 5 min, appointment reminders 24h and 1h before (claimed rows, idempotent).
  startAppointmentReminderJob();
  // Coaching mode: daily ~10:00 Dhaka instalment SMS follow-up (claimed stamps, idempotent).
  startCoachingReminderJob();
  // AI fee recovery: daily ~09:00 Dhaka auto-prepare of reminder drafts (never sends).
  startFeeRecoveryJob();
}

const PORT = env.PORT || 3001;

async function startServer() {
  try {
    // Test Database connection
    await prisma.$connect();
    logger.info('Database connected successfully');


    // Redis is not required for the app to serve requests (the in-app
    // notification write is synchronous), but email/SMS delivery, fee
    // reminders and the subscription lifecycle scan all run on BullMQ. Probe
    // it once at boot so a misconfigured REDIS_URL is obvious in the logs
    // rather than surfacing later as silently-undelivered notifications.
    const redisOk = await pingRedis();
    if (redisOk) {
      logger.info(`Redis reachable (host: ${REDIS_HOST}, TLS: ${REDIS_IS_TLS ? 'yes' : 'NO'})`);
    } else {
      logger.error(
        `Redis NOT reachable at ${REDIS_HOST} (TLS: ${REDIS_IS_TLS ? 'yes' : 'no'}). ` +
          'Queued email/SMS, fee reminders and the subscription lifecycle scan will not run. ' +
          'Check REDIS_URL — an Upstash/Redis-Cloud host needs a rediss:// URL.',
      );
    }

    server.listen(PORT, () => {
      logger.info(`Server is running in ${env.NODE_ENV} mode on port ${PORT}`);
      logger.info(`Health check endpoint: ${env.APP_URL}/health`);
    });

    // P0: say plainly which money paths are real.
    logger.info(describeGatewayModes());
    logger.info(
      `Platform billing (SSLCommerz): ${env.SSLCOMMERZ_ENABLED ? 'ENABLED' : 'DISABLED'}; ` +
        `email transport: ${currentTransportMode()}; SMS: ${describeSmsMode()};` +
        `queue prefix: "${env.QUEUE_PREFIX}"`,
    );

    if (!env.BACKGROUND_JOBS) {
      logger.warn(
        'BACKGROUND_JOBS=false: schedulers and queue workers are NOT running (API only). ' +
          `Notification email/SMS jobs and fee reminders enqueued by this process stay in queue prefix "${env.QUEUE_PREFIX}" ` +
          'until a service with BACKGROUND_JOBS=true and the SAME QUEUE_PREFIX/REDIS_URL runs. ' +
          'Auth mail (password reset, 2FA, verification) does not use the queue and is still sent directly.',
      );
      return;
    }

    await startWorkers();
    startSchedulers();

    // Registers the repeatable subscription-lifecycle-scan job (fixed jobId,
    // safe to call on every restart — BullMQ won't duplicate it). Fired
    // AFTER the HTTP server is already listening, not awaited before it:
    // this call needs Redis (via billingQueue, configured per BullMQ's own
    // requirement with maxRetriesPerRequest: null), which means it retries
    // INDEFINITELY on connection trouble with no timeout. Blocking
    // server.listen() on it turns any transient Redis hiccup during boot
    // into an indefinite hang — which is exactly what previously made
    // Render's deploy health check time out and mark the deploy failed,
    // even though the HTTP server itself was otherwise fine. Registering
    // it after listen() means a slow/retrying Redis connection only delays
    // the repeatable job's registration, never the app's availability.
    registerSubscriptionLifecycleJob().catch((error) => {
      logger.error('Failed to register subscription-lifecycle-scan job', {
        error: error instanceof Error ? error.message : String(error),
      });
    });
  } catch (error) {
    logger.error('Failed to start server', {
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }
}

// Graceful shutdown helper
let shuttingDown = false;
async function gracefulShutdown(signal: string, exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`Received ${signal}. Shutting down server gracefully...`);

  stopHolidaySyncJob();
  stopFeeOverdueJob();
  stopLibraryOverdueJob();
  stopReportScheduleJob();
  stopDataExportJob();
  stopDomainCheckJob();
  stopEmailDeferredRetryJob();
  stopCrmDigestJob();
  stopTrashPurgeJob();
  stopFileCleanupJob();
  stopFeeDuesRefreshJob();
  stopPlatformBillingJob();
  stopSmsStatusPollJob();
  stopAppointmentReminderJob();
  stopCoachingReminderJob();
  stopFeeRecoveryJob();

  // Stop HTTP server from accepting new requests
  server.close(async () => {
    logger.info('HTTP server closed');

    try {
      // Shutdown BullMQ Workers
      await Promise.all(workers.map((w) => w.close()));
      if (workers.length) logger.info('BullMQ workers closed');

      // Close Redis connection
      await closeRedis();

      // Disconnect Prisma client
      await prisma.$disconnect();
      logger.info('Prisma disconnected gracefully');

      await flushErrorTracking();
      process.exit(exitCode);
    } catch (err) {
      logger.error('Error during graceful shutdown', {
        error: err instanceof Error ? err.message : String(err),
      });
      process.exit(1);
    }
  });

  // Force shutdown after 10s if graceful shutdown hangs
  setTimeout(() => {
    logger.error('Could not close connections in time, forcefully shutting down');
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// P6 (C1): a stray rejection or exception leaves the process in an unknown
// state — log it, report it (Sentry, when SENTRY_DSN is set), then drain and
// exit non-zero so the supervisor (Docker/Render) starts a clean instance.
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection — shutting down', {
    error: reason instanceof Error ? reason.stack ?? reason.message : String(reason),
  });
  captureError(reason, { kind: 'unhandledRejection' });
  void gracefulShutdown('unhandledRejection', 1);
});
process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception — shutting down', { error: error.stack ?? error.message });
  captureError(error, { kind: 'uncaughtException' });
  void gracefulShutdown('uncaughtException', 1);
});

startServer();
