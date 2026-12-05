import { createApp } from './app.js';
import type { Env } from './types.js';

export default {
  fetch(request: Request, env: Env, executionContext: ExecutionContext): Response | Promise<Response> {
    return createApp(env).fetch(request, env, executionContext);
  },
};

export { BattleRoom } from './durable/BattleRoom.js';
