import test from 'node:test';
import assert from 'node:assert/strict';
import {
    resolveTableScrollAxis,
    shouldBlockTableBoundaryBounce,
} from './tableScrollLock.js';

test('resolveTableScrollAxis keeps tiny jitter pending and locks x or y with vertical preference', () => {
    assert.equal(resolveTableScrollAxis({ dx: 1, dy: 1 }), 'pending');
    assert.equal(resolveTableScrollAxis({ dx: -1.5, dy: 0.5 }), 'pending');

    assert.equal(resolveTableScrollAxis({ dx: 12, dy: 4 }), 'x');
    assert.equal(resolveTableScrollAxis({ dx: -15, dy: 10 }), 'x');

    assert.equal(resolveTableScrollAxis({ dx: 2, dy: 12 }), 'y');
    assert.equal(resolveTableScrollAxis({ dx: 5, dy: 5 }), 'y');
    assert.equal(resolveTableScrollAxis({ dx: 0, dy: -3 }), 'y');
});

test('shouldBlockTableBoundaryBounce blocks outward vertical edge pulls and allows in-bounds or inward pulls', () => {
    // Non-scrollable vertically -> always block
    assert.equal(
        shouldBlockTableBoundaryBounce({
            axis: 'y',
            stepX: 0,
            stepY: 4,
            scrollLeft: 0,
            scrollTop: 0,
            maxScrollLeft: 200,
            maxScrollTop: 0,
        }),
        true,
    );

    // At top edge pulling down (stepY > 0) -> block; pushing up (stepY < 0) -> allow
    assert.equal(
        shouldBlockTableBoundaryBounce({
            axis: 'y',
            stepX: 0,
            stepY: 6,
            scrollLeft: 0,
            scrollTop: 0.5,
            maxScrollLeft: 200,
            maxScrollTop: 400,
        }),
        true,
    );
    assert.equal(
        shouldBlockTableBoundaryBounce({
            axis: 'y',
            stepX: 0,
            stepY: -6,
            scrollLeft: 0,
            scrollTop: 0,
            maxScrollLeft: 200,
            maxScrollTop: 400,
        }),
        false,
    );

    // At bottom edge pushing up (stepY < 0) -> block; pulling down (stepY > 0) -> allow
    assert.equal(
        shouldBlockTableBoundaryBounce({
            axis: 'y',
            stepX: 0,
            stepY: -6,
            scrollLeft: 0,
            scrollTop: 399.5,
            maxScrollLeft: 200,
            maxScrollTop: 400,
        }),
        true,
    );
    assert.equal(
        shouldBlockTableBoundaryBounce({
            axis: 'y',
            stepX: 0,
            stepY: 6,
            scrollLeft: 0,
            scrollTop: 400,
            maxScrollLeft: 200,
            maxScrollTop: 400,
        }),
        false,
    );

    // Mid-scroll -> allow
    assert.equal(
        shouldBlockTableBoundaryBounce({
            axis: 'y',
            stepX: 0,
            stepY: 8,
            scrollLeft: 0,
            scrollTop: 150,
            maxScrollLeft: 200,
            maxScrollTop: 400,
        }),
        false,
    );
});

test('shouldBlockTableBoundaryBounce blocks outward horizontal edge pulls and handles non-scrollable tables', () => {
    // Non-scrollable horizontally (e.g., compact mobile table) -> always block
    assert.equal(
        shouldBlockTableBoundaryBounce({
            axis: 'x',
            stepX: -5,
            stepY: 0,
            scrollLeft: 0,
            scrollTop: 50,
            maxScrollLeft: 0,
            maxScrollTop: 400,
        }),
        true,
    );

    // At left edge pulling right (stepX > 0) -> block; pushing left (stepX < 0) -> allow
    assert.equal(
        shouldBlockTableBoundaryBounce({
            axis: 'x',
            stepX: 5,
            stepY: 0,
            scrollLeft: 0,
            scrollTop: 50,
            maxScrollLeft: 300,
            maxScrollTop: 400,
        }),
        true,
    );
    assert.equal(
        shouldBlockTableBoundaryBounce({
            axis: 'x',
            stepX: -5,
            stepY: 0,
            scrollLeft: 0,
            scrollTop: 50,
            maxScrollLeft: 300,
            maxScrollTop: 400,
        }),
        false,
    );

    // At right edge pushing left (stepX < 0) -> block; pulling right (stepX > 0) -> allow
    assert.equal(
        shouldBlockTableBoundaryBounce({
            axis: 'x',
            stepX: -5,
            stepY: 0,
            scrollLeft: 299.5,
            scrollTop: 50,
            maxScrollLeft: 300,
            maxScrollTop: 400,
        }),
        true,
    );
    assert.equal(
        shouldBlockTableBoundaryBounce({
            axis: 'x',
            stepX: 5,
            stepY: 0,
            scrollLeft: 300,
            scrollTop: 50,
            maxScrollLeft: 300,
            maxScrollTop: 400,
        }),
        false,
    );

    // Mid-scroll or pending -> allow
    assert.equal(
        shouldBlockTableBoundaryBounce({
            axis: 'x',
            stepX: 8,
            stepY: 0,
            scrollLeft: 120,
            scrollTop: 50,
            maxScrollLeft: 300,
            maxScrollTop: 400,
        }),
        false,
    );
    assert.equal(
        shouldBlockTableBoundaryBounce({
            axis: 'pending',
            stepX: 8,
            stepY: 8,
            scrollLeft: 0,
            scrollTop: 0,
            maxScrollLeft: 300,
            maxScrollTop: 400,
        }),
        false,
    );
});
