// Scheduled jobs: people who left are taken off the list twice a minute, and answers from Ask are thrown away after a day.
import { cronJobs } from 'convex/server';
import { internal } from './_generated/api';

const crons = cronJobs();
crons.interval('remove people who left', { seconds: 30 }, internal.presence.sweep, {});
crons.interval('forget old answers', { hours: 6 }, internal.asks.sweep, {});
export default crons;
