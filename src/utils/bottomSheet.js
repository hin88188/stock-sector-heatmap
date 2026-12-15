export const SHEET_DRAG_START_PX = 8;
export const SHEET_VERTICAL_RATIO = 1.3;
export const SHEET_DISMISS_DISTANCE_PX = 96;
export const SHEET_DISMISS_VELOCITY_PX_MS = 0.45;
export const SHEET_FLICK_MIN_DISTANCE_PX = 24;

/**
 * 判斷手機抽屜觸控手勢意圖：'pending' | 'drag' | 'ignore'
 * 內容區需 scrollTop <= 1 且向下垂直位移明顯大於水平位移（保護圖表橫向查價）
 */
export const classifySheetTouchIntent = ({ dx, dy, startedInHandle, scrollTop = 0 }) => {
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    if (startedInHandle) {
        if (absDx < SHEET_DRAG_START_PX && absDy < SHEET_DRAG_START_PX) return 'pending';
        if (dy > 0 && dy >= absDx) return 'drag';
        return 'ignore';
    }

    if (scrollTop > 1) return 'ignore';
    if (absDx < SHEET_DRAG_START_PX && absDy < SHEET_DRAG_START_PX) return 'pending';
    if (dy > 0 && dy >= absDx * SHEET_VERTICAL_RATIO) return 'drag';
    return 'ignore';
};

/**
 * 放開手指時是否達到下拉關閉門檻（距離或快速下撥）
 */
export const shouldDismissSheet = ({
    offsetY,
    velocityY,
    thresholdPx = SHEET_DISMISS_DISTANCE_PX,
    velocityThreshold = SHEET_DISMISS_VELOCITY_PX_MS,
}) => offsetY >= thresholdPx || (offsetY >= SHEET_FLICK_MIN_DISTANCE_PX && velocityY >= velocityThreshold);

/**
 * 依拖曳位移計算半透明背景遮罩透明度（0.15 ~ 1）
 */
export const computeBackdropOpacity = (offsetY, sheetHeight = 500) => {
    const progress = Math.max(0, Math.min(1, offsetY / Math.max(240, sheetHeight || 500)));
    return Math.max(0.15, Number((1 - progress * 0.85).toFixed(3)));
};
