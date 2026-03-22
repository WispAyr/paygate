import { Queue, Worker } from 'bullmq';

const connection = {
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  maxRetriesPerRequest: null,
};

export const webhookQueue = new Queue('webhook-forward', { connection });

interface ForwardPayload {
  callbackUrl: string;
  event: {
    type: string;
    data: any;
    tenantId: string;
    merchantId?: string;
    timestamp: string;
  };
}

export function startWebhookWorker() {
  const worker = new Worker<ForwardPayload>('webhook-forward', async (job) => {
    const { callbackUrl, event } = job.data;
    const response = await fetch(callbackUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-PayGate-Event': event.type },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      throw new Error(`Callback failed: ${response.status} ${response.statusText}`);
    }
  }, {
    connection,
    concurrency: 5,
    limiter: { max: 50, duration: 1000 },
  });

  worker.on('failed', (job, err) => {
    console.error(`Webhook forward failed [${job?.id}]:`, err.message);
  });

  worker.on('completed', (job) => {
    console.log(`Webhook forwarded [${job.id}]`);
  });

  return worker;
}
