import test from 'node:test';
import assert from 'node:assert/strict';
import {
    classifySheetTouchIntent,
    shouldDismissSheet,
    computeBackdropOpacity,
} from './bottomSheet.js';

test('classifySheetTouchIntent handles grab/header bar drags, jitter, and non-downward swipes', () => {
    assert.equal(classifySheetTouchIntent({ dx: 3, dy: 5, startedInHandle: true, scrollTop: 120 }), 'pending');
    assert.equal(classifySheetTouchIntent({ dx: 4, dy: 12, startedInHandle: true, scrollTop: 120 }), 'drag');
    assert.equal(classifySheetTouchIntent({ dx: 2, dy: -12, startedInHandle: true, scrollTop: 0 }), 'ignore');
    assert.equal(classifySheetTouchIntent({ dx: 20, dy: 10, startedInHandle: true, scrollTop: 0 }), 'ignore');
});

test('classifySheetTouchIntent protects chart horizontal scrubbing and scrolled-down content', () => {
    // At top: clear downward pull engages drag
    assert.equal(classifySheetTouchIntent({ dx: 5, dy: 16, startedInHandle: false, scrollTop: 0 }), 'drag');
    assert.equal(classifySheetTouchIntent({ dx: 10, dy: 13, startedInHandle: false, scrollTop: 1 }), 'drag');

    // Small movement stays pending
    assert.equal(classifySheetTouchIntent({ dx: 4, dy: 6, startedInHandle: false, scrollTop: 0 }), 'pending');

    // Horizontal chart scrubbing or upward scroll is ignored
    assert.equal(classifySheetTouchIntent({ dx: 20, dy: 10, startedInHandle: false, scrollTop: 0 }), 'ignore');
    assert.equal(classifySheetTouchIntent({ dx: 0, dy: -15, startedInHandle: false, scrollTop: 0 }), 'ignore');

    // Already scrolled down: never hijack pull-to-dismiss from content
    assert.equal(classifySheetTouchIntent({ dx: 0, dy: 24, startedInHandle: false, scrollTop: 12 }), 'ignore');
});

test('shouldDismissSheet enforces distance and flick thresholds', () => {
    assert.equal(shouldDismissSheet({ offsetY: 96, velocityY: 0 }), true);
    assert.equal(shouldDismissSheet({ offsetY: 140, velocityY: 0.1 }), true);
    assert.equal(shouldDismissSheet({ offsetY: 30, velocityY: 0.5 }), true);
    assert.equal(shouldDismissSheet({ offsetY: 24, velocityY: 0.45 }), true);

    // Fast jittery tap (< 24px) must not dismiss
    assert.equal(shouldDismissSheet({ offsetY: 10, velocityY: 0.9 }), false);
    // Slow shallow pull must spring back
    assert.equal(shouldDismissSheet({ offsetY: 60, velocityY: 0.2 }), false);
});

test('computeBackdropOpacity clamps cleanly between 1 and 0.15', () => {
    assert.equal(computeBackdropOpacity(0, 500), 1);
    assert.equal(computeBackdropOpacity(-20, 500), 1);
    assert.equal(computeBackdropOpacity(250, 500), 0.575);
    assert.equal(computeBackdropOpacity(500, 500), 0.15);
    assert.equal(computeBackdropOpacity(900, 500), 0.15);
});
