import { useEffect, useRef } from 'react';
import {
    resolveTableScrollAxis,
    shouldBlockTableBoundaryBounce,
} from '../utils/tableScrollLock.js';

const attach1DBoundaryGuard = (el, targetAxis) => {
    const state = {
        active: false,
        axis: 'pending',
        startX: 0,
        startY: 0,
        lastX: 0,
        lastY: 0,
    };

    const onTouchStart = (e) => {
        if (e.touches.length !== 1) {
            state.active = false;
            return;
        }
        const touch = e.touches[0];
        state.active = true;
        state.axis = 'pending';
        state.startX = touch.clientX;
        state.startY = touch.clientY;
        state.lastX = touch.clientX;
        state.lastY = touch.clientY;
    };

    const onTouchMove = (e) => {
        if (!state.active || e.touches.length !== 1) return;
        const touch = e.touches[0];
        const dx = touch.clientX - state.startX;
        const dy = touch.clientY - state.startY;
        const stepX = touch.clientX - state.lastX;
        const stepY = touch.clientY - state.lastY;
        state.lastX = touch.clientX;
        state.lastY = touch.clientY;

        if (state.axis === 'pending') {
            const nextAxis = resolveTableScrollAxis({ dx, dy });
            if (nextAxis === 'pending') return;
            state.axis = nextAxis;
        }

        if (state.axis !== targetAxis) return;

        const maxScrollLeft = targetAxis === 'x' ? Math.max(0, el.scrollWidth - el.clientWidth) : 0;
        const maxScrollTop = targetAxis === 'y' ? Math.max(0, el.scrollHeight - el.clientHeight) : 0;

        if (
            shouldBlockTableBoundaryBounce({
                axis: targetAxis,
                stepX: stepX || dx,
                stepY: stepY || dy,
                scrollLeft: targetAxis === 'x' ? el.scrollLeft : 0,
                scrollTop: targetAxis === 'y' ? el.scrollTop : 0,
                maxScrollLeft,
                maxScrollTop,
            })
        ) {
            if (e.cancelable) e.preventDefault();
        }
    };

    const onTouchEnd = () => {
        state.active = false;
        state.axis = 'pending';
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
        el.removeEventListener('touchstart', onTouchStart);
        el.removeEventListener('touchmove', onTouchMove);
        el.removeEventListener('touchend', onTouchEnd);
        el.removeEventListener('touchcancel', onTouchEnd);
    };
};

/**
 * 分軸 1D 巢狀表格滾動同步與 iOS Safari 邊界防回彈 Hook：
 * - 外層純 Y 軸垂直滾動 + 內層右側純 X 軸水平滾動（由 WebKit 原生手勢仲裁嚴格二選一鎖定單軸）
 * - 單向由內容區 `bodyHorizontalRef` 驅動 `headerTrackRef` 的 GPU `translate3d` 位移（避免雙向 scrollLeft 互踢抖動），並透過 `data-scrolled-x` 控制左側固定欄陰影
 * - 各自於 1D 邊界外拉時呼叫 `preventDefault()` 阻斷橡皮筋回彈露白
 */
export const useSplitTableScroll = ({
    verticalRef,
    headerTrackRef,
    bodyHorizontalRef,
    leftShadowRefs = [],
    enabled = true,
}) => {
    const leftShadowRefsRef = useRef(leftShadowRefs);
    leftShadowRefsRef.current = leftShadowRefs;

    useEffect(() => {
        const vEl = verticalRef?.current;
        const bodyH = bodyHorizontalRef?.current;
        if (!enabled || !vEl || !bodyH) return;

        const updateShadow = (scrollLeft) => {
            const val = scrollLeft > 1 ? 'true' : 'false';
            for (const ref of leftShadowRefsRef.current) {
                if (ref?.current) ref.current.dataset.scrolledX = val;
            }
        };

        const syncHeaderAndShadow = () => {
            const maxScrollLeft = Math.max(0, bodyH.scrollWidth - bodyH.clientWidth);
            const clampedLeft = Math.max(0, Math.min(bodyH.scrollLeft, maxScrollLeft));
            const headerTrack = headerTrackRef?.current;
            if (headerTrack) {
                headerTrack.style.transform = `translate3d(${-clampedLeft}px, 0, 0)`;
            }
            updateShadow(clampedLeft);
        };

        syncHeaderAndShadow();
        bodyH.addEventListener('scroll', syncHeaderAndShadow, { passive: true });

        const cleanV = attach1DBoundaryGuard(vEl, 'y');
        const cleanBodyH = attach1DBoundaryGuard(bodyH, 'x');

        return () => {
            bodyH.removeEventListener('scroll', syncHeaderAndShadow);
            cleanV();
            cleanBodyH();
            if (headerTrackRef?.current) {
                headerTrackRef.current.style.transform = '';
            }
            updateShadow(0);
        };
    }, [verticalRef, headerTrackRef, bodyHorizontalRef, enabled]);
};
