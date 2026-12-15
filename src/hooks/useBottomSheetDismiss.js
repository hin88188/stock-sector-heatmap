import { useState, useEffect, useRef } from 'react';
import {
    classifySheetTouchIntent,
    shouldDismissSheet,
    computeBackdropOpacity,
} from '../utils/bottomSheet.js';

const DISMISS_DURATION_MS = 180;
const SPRING_BACK_DURATION_MS = 220;

const getElementTarget = (target) => {
    if (!target) return null;
    return target.nodeType === 1 ? target : target.parentElement || null;
};

/**
 * 手機端 Bottom Sheet 跟手下拉收起手勢 Hook：
 * - 頂部橫條 / 標題區隨時可下拉
 * - 內容區於 scrollTop <= 1 且向下垂直位移明顯大於水平時才接管（保護圖表橫向查價）
 */
export const useBottomSheetDismiss = ({
    enabled,
    sheetRef,
    backdropRef,
    getScrollElement,
    onClose,
    mobileBreakpointPx = 1024,
}) => {
    const [isHandlePressed, setIsHandlePressed] = useState(false);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;
    const getScrollElementRef = useRef(getScrollElement);
    getScrollElementRef.current = getScrollElement;
    const closingRef = useRef(false);
    const timerRef = useRef(null);

    useEffect(() => {
        const sheetEl = sheetRef?.current;
        const backdropEl = backdropRef?.current;

        const clearTimer = () => {
            if (timerRef.current !== null) {
                clearTimeout(timerRef.current);
                timerRef.current = null;
            }
        };

        const clearStyles = () => {
            if (sheetEl) {
                sheetEl.style.transition = '';
                sheetEl.style.transform = '';
                sheetEl.style.willChange = '';
            }
            if (backdropEl) {
                backdropEl.style.transition = '';
                backdropEl.style.opacity = '';
            }
        };

        if (!enabled || !sheetEl) {
            closingRef.current = false;
            setIsHandlePressed(false);
            clearTimer();
            clearStyles();
            return;
        }

        const gesture = {
            active: false,
            startedInHandle: false,
            startScrollTop: 0,
            startX: 0,
            startY: 0,
            dragAnchorY: 0,
            lastY: 0,
            lastTime: 0,
            velocityY: 0,
            intent: 'pending',
            offsetY: 0,
        };

        const prefersReducedMotion = () =>
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

        const springBack = () => {
            if (prefersReducedMotion()) {
                clearStyles();
                return;
            }
            sheetEl.style.transition = `transform ${SPRING_BACK_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
            sheetEl.style.transform = 'translate3d(0, 0, 0)';
            if (backdropEl) {
                backdropEl.style.transition = `opacity ${SPRING_BACK_DURATION_MS}ms ease-out`;
                backdropEl.style.opacity = '';
            }
            clearTimer();
            timerRef.current = setTimeout(() => {
                timerRef.current = null;
                if (!closingRef.current) clearStyles();
            }, SPRING_BACK_DURATION_MS);
        };

        const onTouchStart = (e) => {
            if (window.innerWidth >= mobileBreakpointPx || closingRef.current || e.touches.length !== 1) {
                return;
            }
            clearTimer();

            const touch = e.touches[0];
            const elTarget = getElementTarget(e.target);
            const startedOnHandleBar = Boolean(elTarget?.closest?.('[data-sheet-handle-bar="true"]'));
            if (startedOnHandleBar) setIsHandlePressed(true);

            gesture.active = true;
            gesture.startedInHandle = Boolean(elTarget?.closest?.('[data-sheet-drag-handle="true"]'));
            gesture.startScrollTop = getScrollElementRef.current?.()?.scrollTop ?? 0;
            gesture.startX = touch.clientX;
            gesture.startY = touch.clientY;
            gesture.dragAnchorY = touch.clientY;
            gesture.lastY = touch.clientY;
            gesture.lastTime = performance.now();
            gesture.velocityY = 0;
            gesture.intent = 'pending';
            gesture.offsetY = 0;
        };

        const onTouchMove = (e) => {
            if (!gesture.active) return;
            if (e.touches.length !== 1) {
                const wasDragging = gesture.intent === 'drag';
                gesture.active = false;
                gesture.intent = 'ignore';
                setIsHandlePressed(false);
                if (wasDragging) springBack();
                return;
            }

            const touch = e.touches[0];
            const now = performance.now();
            const dx = touch.clientX - gesture.startX;
            const dy = touch.clientY - gesture.startY;

            if (gesture.intent === 'pending') {
                const currentScrollTop = Math.max(
                    gesture.startScrollTop,
                    getScrollElementRef.current?.()?.scrollTop ?? 0
                );
                const nextIntent = classifySheetTouchIntent({
                    dx,
                    dy,
                    startedInHandle: gesture.startedInHandle,
                    scrollTop: currentScrollTop,
                });
                if (nextIntent === 'ignore') {
                    gesture.intent = 'ignore';
                    return;
                }
                if (nextIntent === 'pending') return;

                gesture.intent = 'drag';
                gesture.dragAnchorY = touch.clientY;
                gesture.lastY = touch.clientY;
                gesture.lastTime = now;
                gesture.velocityY = 0;
            }

            if (gesture.intent === 'drag') {
                if (e.cancelable) e.preventDefault();

                const offsetY = Math.max(0, touch.clientY - gesture.dragAnchorY);
                const dt = Math.max(1, now - gesture.lastTime);
                const instantVelocity = (touch.clientY - gesture.lastY) / dt;
                gesture.velocityY = gesture.velocityY * 0.4 + instantVelocity * 0.6;
                gesture.lastY = touch.clientY;
                gesture.lastTime = now;
                gesture.offsetY = offsetY;

                sheetEl.style.transition = 'none';
                sheetEl.style.willChange = 'transform';
                sheetEl.style.transform = `translate3d(0, ${offsetY}px, 0)`;

                if (backdropEl) {
                    backdropEl.style.transition = 'none';
                    backdropEl.style.opacity = String(computeBackdropOpacity(offsetY, sheetEl.offsetHeight));
                }
            }
        };

        const onTouchEnd = (e) => {
            setIsHandlePressed(false);
            if (!gesture.active) return;
            gesture.active = false;

            if (gesture.intent !== 'drag') return;

            const dismiss =
                e.type !== 'touchcancel' &&
                shouldDismissSheet({
                    offsetY: gesture.offsetY,
                    velocityY: gesture.velocityY,
                });

            if (dismiss) {
                closingRef.current = true;
                if (prefersReducedMotion()) {
                    clearStyles();
                    onCloseRef.current?.();
                    return;
                }
                sheetEl.style.transition = `transform ${DISMISS_DURATION_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`;
                sheetEl.style.transform = 'translate3d(0, 100%, 0)';
                if (backdropEl) {
                    backdropEl.style.transition = `opacity ${DISMISS_DURATION_MS}ms ease-out`;
                    backdropEl.style.opacity = '0';
                }
                clearTimer();
                timerRef.current = setTimeout(() => {
                    timerRef.current = null;
                    onCloseRef.current?.();
                }, DISMISS_DURATION_MS);
            } else {
                springBack();
            }
        };

        sheetEl.addEventListener('touchstart', onTouchStart, { passive: true });
        sheetEl.addEventListener('touchmove', onTouchMove, { passive: false });
        sheetEl.addEventListener('touchend', onTouchEnd, { passive: true });
        sheetEl.addEventListener('touchcancel', onTouchEnd, { passive: true });

        return () => {
            sheetEl.removeEventListener('touchstart', onTouchStart);
            sheetEl.removeEventListener('touchmove', onTouchMove);
            sheetEl.removeEventListener('touchend', onTouchEnd);
            sheetEl.removeEventListener('touchcancel', onTouchEnd);
            clearTimer();
            closingRef.current = false;
            setIsHandlePressed(false);
            clearStyles();
        };
    }, [enabled, sheetRef, backdropRef, mobileBreakpointPx]);

    return { isHandlePressed };
};
