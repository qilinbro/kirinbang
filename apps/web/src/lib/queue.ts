import { Queue } from "bullmq";

import { getRedis } from "./redis";

let queue: Queue | undefined;

export function getContentQueue() {
    queue ??= new Queue("content-pipeline", {
        connection: getRedis(),
        defaultJobOptions: {
            attempts: 3,
            backoff: { type: "exponential", delay: 5000 },
            removeOnComplete: { age: 7 * 24 * 60 * 60, count: 1000 },
            removeOnFail: { age: 30 * 24 * 60 * 60, count: 5000 },
        },
    });
    return queue;
}
