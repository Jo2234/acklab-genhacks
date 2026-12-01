export const policies = {
  repeat: 'Run every attempt',
  check: 'Check, then write',
  atomic: 'Atomic key + write',
};

export const scenarios = {
  lost: {
    title: 'Lost acknowledgment',
    description: 'The first worker commits at 180 ms, but its acknowledgment never reaches the client. The retry starts after a 300 ms timeout.',
    timeout: 300, work: [180, 180, 180], lost: [1], attempts: 3,
  },
  overlap: {
    title: 'Slow worker',
    description: 'The first worker needs 540 ms. A second worker starts after 300 ms, while the first is still running. Neither sees a stored result at start.',
    timeout: 300, work: [540, 120, 120], lost: [], attempts: 3,
  },
  blackout: {
    title: 'All acknowledgments lost',
    description: 'Every acknowledgment is dropped even though workers finish. See what the caller can conclude when its retry budget is exhausted.',
    timeout: 300, work: [180, 180, 180], lost: [1, 2, 3], attempts: 3,
  },
};

export function simulate(scenario, policy) {
  const queue = [{ time: 0, type: 'send', id: 1 }];
  const events = [];
  const committed = [];
  let sends = 0;
  let acknowledged = false;
  let exhausted = false;
  let callerTime = null;

  const priority = { finish: 0, ack: 1, timeout: 2, send: 3 };
  const enqueue = (time, type, id, seen = false) => queue.push({ time, type, id, seen });
  while (queue.length) {
    queue.sort((a, b) => a.time - b.time || priority[a.type] - priority[b.type] || a.id - b.id);
    const { time, type, id, seen } = queue.shift();
    const add = (kind, message) => events.push({ time, id, kind, message });

    if (type === 'send') {
      if (acknowledged) continue;
      sends++;
      add('send', 'Submitted job with key JOB-042');
      const cached = policy !== 'repeat' && committed.length > 0;
      if (cached) {
        add('reuse', 'Stored result found at worker start');
      } else if (policy === 'check') {
        add('check', 'No stored result found at worker start');
      }
      enqueue(time + (cached ? 0 : scenario.work[id - 1]), 'finish', id, cached);
      enqueue(time + scenario.timeout, 'timeout', id);
    }

    if (type === 'finish') {
      if (seen) {
        add('reuse', 'Replied with the stored result');
      } else if (policy === 'atomic' && committed.length) {
        add('reuse', 'Atomic write rejected a duplicate and returned the stored result');
      } else {
        committed.push(id);
        add(committed.length === 1 ? 'write' : 'duplicate', committed.length === 1
          ? 'Recorded the side effect'
          : 'Recorded a duplicate side effect');
      }
      if (scenario.lost.includes(id)) {
        add('lost', 'Acknowledgment dropped');
      } else {
        enqueue(time, 'ack', id);
      }
    }

    if (type === 'ack') {
      if (acknowledged || exhausted) {
        add('late', 'Acknowledgment arrived after the caller finished');
      } else {
        acknowledged = true;
        callerTime = time;
        add('ack', 'Caller received confirmation');
      }
    }

    if (type === 'timeout' && !acknowledged) {
      if (id < scenario.attempts) {
        add('timeout', 'Timed out and scheduled a retry');
        enqueue(time, 'send', id + 1);
      } else {
        exhausted = true;
        callerTime = time;
        add('timeout', 'Retry budget exhausted. Caller has no confirmation');
      }
    }
  }

  return { events, sends, effects: committed.length, duplicates: Math.max(0, committed.length - 1),
    callerTime, outcome: acknowledged ? 'Confirmed' : 'Unknown' };
}
