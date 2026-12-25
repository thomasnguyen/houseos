// One question to the AI, without waiting on one slow call. The main model usually answers in seconds, but now and then the same question takes
// it 40. So when it is slow it is asked a second time, then the backup is asked too, and the first answer that passes the checks is used. The
// rest are stopped, and whatever they still say is ignored.
// It knows nothing about rooms: `passes` comes from ask.js. test/relay.test.mjs runs it against stand-ins.

// In ms, counted from the start of a round. One question has up to three rounds, when an answer is sent back to be corrected
export const PACE = {
  second: 10_000, // the main model is asked once more
  backup: 18_000, // the backup is asked too
  trust: 28_000, // until now the main model comes first, because the backup follows requests less well
  mend: 4_000, // an answer that needs correcting waits this long for a better one that is already on its way
};
// Three rounds, and each of the two extra calls once
export const MOST_CALLS = 5;

export type Caller = 'main' | 'backup';
type Passes = (text: string) => boolean;
type Options<M> = {
  call: (who: Caller, messages: M, signal: AbortSignal) => Promise<string>;
  backupCouldHelp: (error: unknown) => boolean; // false when it sits behind the same closed door, such as a refused key
  onTrouble?: (error: unknown) => void;
  pace?: typeof PACE;
};
type Heard = { text: string; who: Caller; good: boolean; at: number };

export function relay<M>({ call, backupCouldHelp, onTrouble = () => {}, pace = PACE }: Options<M>) {
  let calls = 0;
  let trouble: unknown = null; // the latest
  let secondUsed = false;
  let backupUsed = false;
  let onlyBackup = false; // once the backup has had to step in, it finishes the question

  return function send(messages: M, _round?: number, passes: Passes = () => true): Promise<string> {
    return new Promise((resolve, reject) => {
      const startedAt = Date.now();
      const running = new Map<AbortController, Caller>();
      const heard: Heard[] = [];
      let backupAsked = false;
      let shut = false; // no other call can help
      let over = false;
      let timer: ReturnType<typeof setTimeout> | undefined;

      function ask(who: Caller) {
        calls++;
        if (who === 'backup') backupUsed = backupAsked = true;
        const stop = new AbortController();
        running.set(stop, who);
        call(who, messages, stop.signal).then(
          (text) => {
            if (over) return;
            running.delete(stop);
            heard.push({ text, who, good: isGood(text), at: Date.now() });
            next();
          },
          (error) => {
            if (over) return;
            running.delete(stop);
            onTrouble(error);
            trouble = error;
            if (!backupCouldHelp(error)) shut = true;
            next();
          },
        );
      }

      // A check that breaks must not leave the question hanging: ask.js looks at the same answer again and reports it
      function isGood(text: string) {
        try {
          return passes(text);
        } catch {
          return false;
        }
      }
      function end() {
        over = true;
        clearTimeout(timer);
        for (const stop of running.keys()) stop.abort();
      }
      function take({ text, who }: Heard) {
        end();
        if (who === 'backup') onlyBackup = true;
        resolve(text);
      }

      // When an answer may be used, if nothing better has come by then
      function usableAt({ who, good, at }: Heard) {
        const mainMayCome = [...running.values()].includes('main') && !heard.some((h) => h.who === 'main');
        const from = who === 'backup' && mainMayCome ? Math.max(at, startedAt + pace.trust) : at;
        return good || !running.size ? from : from + pace.mend;
      }

      // Looks at where things stand after every answer, failure and pause
      function next() {
        if (over) return;
        clearTimeout(timer);
        const now = Date.now();
        const best = heard
          .filter((h) => usableAt(h) <= now)
          .sort(
            (a, b) =>
              Number(b.good) - Number(a.good) || Number(a.who === 'backup') - Number(b.who === 'backup'),
          )[0];
        if (best) return take(best);

        const mayAsk = !shut && calls < MOST_CALLS;
        if (!running.size) {
          // Every call failed
          if (mayAsk && !backupAsked) {
            onlyBackup = true;
            return ask('backup');
          }
          end();
          return reject(trouble);
        }
        const waits = heard.map(usableAt);
        if (mayAsk && !onlyBackup && !heard.length) {
          if (!secondUsed) {
            if (now >= startedAt + pace.second) {
              secondUsed = true;
              ask('main');
            } else waits.push(startedAt + pace.second);
          }
          if (!backupUsed) {
            if (now >= startedAt + pace.backup) ask('backup');
            else waits.push(startedAt + pace.backup);
          }
        }
        if (waits.length) timer = setTimeout(next, Math.max(1, Math.min(...waits) - Date.now()));
      }

      if (calls >= MOST_CALLS) return reject(trouble); // only after a call failed: three rounds alone never get here
      ask(onlyBackup ? 'backup' : 'main');
      next();
    });
  };
}
