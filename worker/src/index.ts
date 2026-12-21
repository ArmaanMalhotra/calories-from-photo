import { handle, type QuotaStore } from './handler';
import { Quota } from './quota';

export { Quota };

export default {
  async fetch(request, env): Promise<Response> {
    // One shared counter object for the whole app (fine for thousands of scans a day).
    const stub = env.QUOTA.get(env.QUOTA.idFromName('global'));
    const quota: QuotaStore = {
      take: (day, keys, limits) => stub.take(day, keys, limits),
      refund: (day, keys) => stub.refund(day, keys),
    };
    return handle(request, env, { quota });
  },
} satisfies ExportedHandler<Env>;
