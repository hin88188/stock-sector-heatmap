import { useEffect } from 'react';
import {
    resolveTableScrollAxis,
    shouldBlockTableBoundaryBounce,
} from '../utils/tableScrollLock.js';

const COAST_LOCK_MS = 350;

/**
 * 2D 表格單軸觸控鎖定與 iOS Safari 邊界防回彈 Hook：
 * - 起手鎖定 X 或 Y 單軸（避免斜滑時行列雙向晃動）
 * - 於四向邊界外拉時呼叫 preventDefault() 阻斷 WebKit 橡皮筋露白，區間內保留原生慣性滾動
 */
export const useTableScrollLock = (containerRef, { enabled = true } = {}) => {
    useEffect(() => {
        const el = containerRef?.current;
        if (!enabled || !el) return;

        const state = {
            active: false,
            axis: 'pending',
            coastingAxis: null,
            startX: 0,
            startY: 0,
            lastX: 0,
            lastY: 0,
            lockedScrollLeft: 0,
            lockedScrollTop: 0,
            coastTimer: null,
        };

        const clearCoastTimer = () => {
            if (state.coastTimer !== null) {
                clearTimeout(state.coastTimer);
                state.coastTimer = null;
            }
        };

        const clampOrthogonalAxis = (activeAxis) => {
            if (activeAxis === 'y' && el.scrollLeft !== state.lockedScrollLeft) {
                el.scrollLeft = state.lockedScrollLeft;
            } else if (activeAxis === 'x' && el.scrollTop !== state.lockedScrollTop) {
                el.scrollTop = state.lockedScrollTop;
            }
        };

        const onTouchStart = (e) => {
            clearCoastTimer();
            state.coastingAxis = null;

            if (e.touches.length !== 1) {
                state.active = false;
                return;
            }

            const touch = e.touches[0];
            const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
            const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);

            state.active = true;
            state.axis = 'pending';
            state.startX = touch.clientX;
            state.startY = touch.clientY;
            state.lastX = touch.clientX;
            state.lastY = touch.clientY;
            state.lockedScrollLeft = Math.max(0, Math.min(el.scrollLeft, maxScrollLeft));
            state.lockedScrollTop = Math.max(0, Math.min(el.scrollTop, maxScrollTop));
        };

        const onTouchMove = (e) => {
            if (!state.active) return;
            if (e.touches.length !== 1) {
                state.active = false;
                return;
            }

            const touch = e.touches[0];
            const dx = touch.clientX - state.startX;
            const dy = touch.clientY - state.startY;
            const stepX = touch.clientX - state.lastX;
            const stepY = touch.clientY - state.lastY;
            state.lastX = touch.clientX;
            state.lastY = touch.clientY;

            const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
            const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);

            if (state.axis === 'pending') {
                const nextAxis = resolveTableScrollAxis({ dx, dy });
                if (nextAxis === 'pending') return;
                state.axis = nextAxis;
                state.lockedScrollLeft = Math.max(0, Math.min(el.scrollLeft, maxScrollLeft));
                state.lockedScrollTop = Math.max(0, Math.min(el.scrollTop, maxScrollTop));
            }

            if (
                shouldBlockTableBoundaryBounce({
                    axis: state.axis,
                    stepX: stepX || dx,
                    stepY: stepY || dy,
                    scrollLeft: el.scrollLeft,
                    scrollTop: el.scrollTop,
                    maxScrollLeft,
                    maxScrollTop,
                })
            ) {
                if (e.cancelable) e.preventDefault();
            }

            clampOrthogonalAxis(state.axis);
        };

        const onScroll = () => {
            const activeAxis = state.active && state.axis !== 'pending'
                ? state.axis
                : state.coastingAxis;
            if (activeAxis) {
                clampOrthogonalAxis(activeAxis);
            }
        };

        const onTouchEnd = () => {
            if (!state.active) return;
            const releasedAxis = state.axis !== 'pending' ? state.axis : null;
            state.active = false;
            state.axis = 'pending';
            state.coastingAxis = releasedAxis;

            clearCoastTimer();
            if (releasedAxis) {
                state.coastTimer = setTimeout(() => {
                    state.coastTimer = null;
                    state.coastingAxis = null;
                }, COAST_LOCK_MS);
            }
        };

        el.addEventListener('touchstart', onTouchStart, { passive: true });
        el.addEventListener('touchmove', onTouchMove, { passive: false });
        el.addEventListener('touchend', onTouchEnd, { passive: true });
        el.addEventListener('touchcancel', onTouchEnd, { passive: true });
        el.addEventListener('scroll', onScroll, { passive: true });

        return () => {
            clearCoastTimer();
            el.removeEventListener('touchstart', onTouchStart);
            el.removeEventListener('touchmove', onTouchMove);
            el.removeEventListener('touchend', onTouchEnd);
            el.removeEventListener('touchcancel', onTouchEnd);
            el.removeEventListener('scroll', onScroll);
        };
    }, [containerRef, enabled]);
};
