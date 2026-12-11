import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ridersByLocalId,
  stopfinderMessageView,
  threadsForLocalId,
} from '../office-tracker/src/stopfinderMessages.js';

describe('Stopfinder message history', () => {
  const thread = {
    id: 10,
    subscriberName: 'Ada Parent',
    statusDescription: 'Unread',
    riderId: 50,
    message: [
      { id: 2, sentBy: -999, sentByName: 'Dispatch', sentOn: '2026-12-10T18:00:00Z', body: 'We will watch for them.' },
      { id: 1, sentBy: 0, sentByName: 'Ada Parent', sentOn: '2026-12-10T17:00:00Z', body: '  Running late.  ' },
    ],
  };

  it('keeps the parent and the office reply, oldest first', () => {
    const view = stopfinderMessageView(thread);
    assert.equal(view.with, 'Ada Parent');
    assert.equal(view.status, 'Unread');
    assert.deepEqual(
      view.messages.map((message) => [message.from, message.mine, message.body]),
      [
        ['Ada Parent', false, 'Running late.'],
        ['Dispatch', true, 'We will watch for them.'],
      ]
    );
  });

  it('shows an office reply as words when Stopfinder stored HTML', () => {
    const view = stopfinderMessageView({
      ...thread,
      message: [
        {
          id: 3,
          sentBy: -999,
          sentByName: 'Dispatch',
          sentOn: '2026-12-10T18:00:00Z',
          body: '<p><span style="color:black;">Thank you for your message!</span></p>',
        },
      ],
    });
    assert.deepEqual(
      view.messages.map((message) => message.body),
      ['Thank you for your message!']
    );
  });

  it('ties a student local id to that rider’s conversations', () => {
    const index = ridersByLocalId(
      [
        { id: 50, localId: 'STU-100' },
        { id: 51, localId: 'STU-200' },
      ],
      [
        { id: 10, riderId: 50 },
        { id: 11, riderId: 50 },
        { id: 12, riderId: 51 },
      ]
    );
    assert.deepEqual(threadsForLocalId(index, 'STU-100'), [10, 11]);
    assert.deepEqual(threadsForLocalId(index, 'STU-200'), [12]);
    assert.deepEqual(threadsForLocalId(index, 'missing'), []);
  });
});
