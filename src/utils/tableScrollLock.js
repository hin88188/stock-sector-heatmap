export const AXIS_LOCK_MIN_PX = 2;
export const AXIS_HORIZONTAL_BIAS = 1.15;
export const BOUNDARY_EPSILON_PX = 1;

/**
 * 依起手位移判定 2D 表格單軸鎖定方向：'pending' | 'x' | 'y'
 * 略微偏向縱向（1.15x）避免斜向拇指滑動誤鎖為橫移
 */
export const resolveTableScrollAxis = ({ dx, dy }) => {
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    if (absDx < AXIS_LOCK_MIN_PX && absDy < AXIS_LOCK_MIN_PX) return 'pending';
    if (absDx > absDy * AXIS_HORIZONTAL_BIAS) return 'x';
    return 'y';
};

/**
 * 判斷手指是否於邊界繼續往外拉動（用於阻斷 iOS Safari 橡皮筋回彈露白）
 * stepX / stepY 為觸控座標變化量（正值代表手指向右 / 向下拖曳，對應往左 / 往上捲動）
 */
export const shouldBlockTableBoundaryBounce = ({
    axis,
    stepX,
    stepY,
    scrollLeft,
    scrollTop,
    maxScrollLeft,
    maxScrollTop,
}) => {
    if (axis === 'y') {
        if (maxScrollTop <= BOUNDARY_EPSILON_PX) return true;
        if (stepY > 0 && scrollTop <= BOUNDARY_EPSILON_PX) return true;
        if (stepY < 0 && scrollTop >= maxScrollTop - BOUNDARY_EPSILON_PX) return true;
        return false;
    }

    if (axis === 'x') {
        if (maxScrollLeft <= BOUNDARY_EPSILON_PX) return true;
        if (stepX > 0 && scrollLeft <= BOUNDARY_EPSILON_PX) return true;
        if (stepX < 0 && scrollLeft >= maxScrollLeft - BOUNDARY_EPSILON_PX) return true;
        return false;
    }

    return false;
};
