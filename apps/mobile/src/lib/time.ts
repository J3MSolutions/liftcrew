import { jobStartsAt } from '@liftcrew/shared';

export { jobStartsAt };

/** Hours from now until a job starts (negative once it has started). */
export function hoursUntilJob(workDate: string, startTime: string, now: Date = new Date()): number {
  return (jobStartsAt(workDate, startTime).getTime() - now.getTime()) / 3_600_000;
}
