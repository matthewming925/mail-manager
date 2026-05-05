import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { prisma } from '@mail-manager/db';
import { createLogger } from '@mail-manager/shared';

const logger = createLogger('api');

const server = Fastify({
  logger: true,
});

await server.register(cors, { origin: process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3001' });
await server.register(helmet);
await server.register(rateLimit, { max: 100, timeWindow: '1 minute' });

// Health check
server.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }));

// ---------------------------------------------------------------------------
// Email Accounts
// ---------------------------------------------------------------------------
import type { FastifyInstance } from 'fastify';

export async function registerRoutes(app: FastifyInstance) {
  // List all accounts
  app.get('/accounts', async () => {
    return prisma.emailAccount.findMany({ where: { isActive: true }, orderBy: { email: 'asc' } });
  });

  // Get account by ID
  app.get('/accounts/:id', async (req) => {
    const { id } = req.params as { id: string };
    return prisma.emailAccount.findUnique({ where: { id } });
  });

  // Get inbox summary
  app.get('/accounts/:id/inbox', async (req) => {
    const { id } = req.params as { id: string };
    const account = await prisma.emailAccount.findUnique({ where: { id } });
    if (!account) throw new Error('Account not found');

    const threads = await prisma.emailThread.count({
      where: { messages: { some: { accountId: id, isInbound: true, isRead: false } } },
    });

    const unread = await prisma.emailMessage.count({
      where: { accountId: id, isInbound: true, isRead: false },
    });

    return { accountId: id, threadCount: threads, unreadCount: unread };
  });

  // ---------------------------------------------------------------------------
  // Applications
  // ---------------------------------------------------------------------------
  app.get('/applications', async (req) => {
    const { status, candidateId, companyId } = req.query as {
      status?: string;
      candidateId?: string;
      companyId?: string;
    };
    return prisma.application.findMany({
      where: {
        ...(status ? { status: status as any } : {}),
        ...(candidateId ? { candidateId } : {}),
        ...(companyId ? { companyId } : {}),
      },
      include: { candidate: true, company: true, job: true },
      orderBy: { updatedAt: 'desc' },
    });
  });

  app.get('/applications/:id', async (req) => {
    const { id } = req.params as { id: string };
    return prisma.application.findUnique({
      where: { id },
      include: {
        candidate: true,
        company: true,
        job: true,
        threads: { include: { messages: { orderBy: { date: 'desc' }, take: 5 } } },
        approvals: { where: { status: 'PENDING' }, orderBy: { createdAt: 'desc' } },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Threads
  // ---------------------------------------------------------------------------
  app.get('/threads/:id', async (req) => {
    const { id } = req.params as { id: string };
    return prisma.emailThread.findUnique({
      where: { id },
      include: {
        messages: { orderBy: { date: 'asc' }, include: { extraction: true } },
        application: { include: { candidate: true, company: true } },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Approvals
  // ---------------------------------------------------------------------------
  app.get('/approvals', async (req) => {
    const { status = 'PENDING' } = req.query as { status?: string };
    return prisma.approval.findMany({
      where: { status: (status as any) || 'PENDING' },
      include: {
        application: { include: { candidate: true, company: true } },
        draftReply: true,
      },
      orderBy: { createdAt: 'asc' },
    });
  });

  app.post('/approvals/:id/approve', async (req) => {
    const { id } = req.params as { id: string };
    const { decision, modifiedDraft } = req.body as { decision?: string; modifiedDraft?: any };

    const approval = await prisma.approval.update({
      where: { id },
      data: {
        status: 'APPROVED',
        decision: decision ?? null,
        decidedAt: new Date(),
      },
    });

    // Update draft if modified
    if (modifiedDraft) {
      await prisma.draftReply.update({
        where: { id: approval.draftReplyId ?? undefined },
        data: modifiedDraft,
      });
    }

    return approval;
  });

  app.post('/approvals/:id/reject', async (req) => {
    const { id } = req.params as { id: string };
    const { decision } = req.body as { decision?: string };

    return prisma.approval.update({
      where: { id },
      data: {
        status: 'REJECTED',
        decision: decision ?? null,
        decidedAt: new Date(),
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Draft Replies
  // ---------------------------------------------------------------------------
  app.get('/drafts', async (req) => {
    const { applicationId, isSent } = req.query as { applicationId?: string; isSent?: string };
    return prisma.draftReply.findMany({
      where: {
        ...(applicationId ? { applicationId } : {}),
        ...(isSent !== undefined ? { isSent: isSent === 'true' } : {}),
      },
      include: { application: { include: { candidate: true, company: true } } },
      orderBy: { createdAt: 'desc' },
    });
  });

  // ---------------------------------------------------------------------------
  // Calendar Events
  // ---------------------------------------------------------------------------
  app.get('/calendar', async (req) => {
    const { start, end } = req.query as { start?: string; end?: string };
    return prisma.calendarEvent.findMany({
      where: {
        ...(start ? { startTime: { gte: new Date(start) } } : {}),
        ...(end ? { endTime: { lte: new Date(end) } } : {}),
      },
      include: { application: { include: { candidate: true, company: true } } },
      orderBy: { startTime: 'asc' },
    });
  });

  // ---------------------------------------------------------------------------
  // Audit Logs
  // ---------------------------------------------------------------------------
  app.get('/audit', async (req) => {
    const { eventType, targetType, targetId, limit = 100 } = req.query as {
      eventType?: string;
      targetType?: string;
      targetId?: string;
      limit?: number;
    };
    return prisma.auditLog.findMany({
      where: {
        ...(eventType ? { eventType } : {}),
        ...(targetType ? { targetType } : {}),
        ...(targetId ? { targetId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Number(limit), 500),
    });
  });

  // ---------------------------------------------------------------------------
  // Ingest test email (for testing pipeline)
  // ---------------------------------------------------------------------------
  app.post('/ingest', async (req) => {
    const { accountId, message } = req.body as { accountId: string; message: any };
    // This is a test endpoint — real ingestion happens via worker
    logger.info({ accountId, messageId: message?.id }, 'Test ingest endpoint called');
    return { received: true, accountId };
  });
}

await server.register(registerRoutes);

const start = async () => {
  try {
    await server.listen({ port: Number(process.env.PORT ?? 3000), host: '0.0.0.0' });
    logger.info(`API server listening on port ${process.env.PORT ?? 3000}`);
  } catch (err) {
    logger.error(err);
    process.exit(1);
  }
};

start();

export { server };
