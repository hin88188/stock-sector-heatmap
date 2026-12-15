import { LANGUAGES } from '../utils/constants.js';
import { Icons } from './Icons.jsx';

export const SettingsPopover = ({
    isOpen,
    onClose,
    darkMode,
    setDarkMode,
    colorScheme,
    setColorScheme,
    language,
    setLanguage,
    fontSizePercent,
    setFontSizePercent,
    onResetAll,
}) => {
    if (!isOpen) return null;

    const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';

    return (
        <>
            <div className="fixed inset-0 z-[70]" onClick={onClose} />
            {/* 固定 px 尺寸，避免根元素 fontSizePercent (50%-200%) 縮放導致面板溢出或按鈕遭裁切 */}
            <div
                className="absolute top-full right-0 mt-[8px] w-[280px] max-w-[calc(100vw-24px)] max-h-[calc(100dvh-72px)] overflow-y-auto overscroll-y-contain rounded-[12px] bg-white dark:bg-[#141923] border border-gray-200 dark:border-white/10 shadow-2xl z-[75] text-gray-800 dark:text-gray-200"
                style={{ fontSize: '13px', lineHeight: '18px' }}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="px-[14px] py-[10px] border-b border-gray-200 dark:border-white/[0.08] flex items-center justify-between">
                    <span className="font-bold text-[13px]">顯示與偏好設定</span>
                    <button
                        type="button"
                        onClick={onClose}
                        className={`p-[4px] rounded-[6px] hover:bg-gray-100 dark:hover:bg-white/10 text-gray-500 ${focusRing}`}
                        aria-label="關閉設定"
                    >
                        <Icons.Close className="w-[16px] h-[16px]" />
                    </button>
                </div>

                {/* 外觀模式 */}
                <div className="px-[14px] py-[10px] border-b border-gray-100 dark:border-white/[0.06] space-y-[8px]">
                    <div className="text-[12px] text-gray-500 dark:text-gray-400 font-medium">外觀模式</div>
                    <div className="grid grid-cols-2 gap-[8px]">
                        <button
                            type="button"
                            onClick={() => setDarkMode(false)}
                            className={`py-[6px] px-[12px] rounded-[8px] text-[12px] font-medium flex items-center justify-center gap-[6px] transition-colors ${focusRing} ${!darkMode
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-100 dark:bg-white/[0.06] text-gray-600 dark:text-gray-300'
                                }`}
                        >
                            <Icons.Sun className="w-[14px] h-[14px]" /> 明亮
                        </button>
                        <button
                            type="button"
                            onClick={() => setDarkMode(true)}
                            className={`py-[6px] px-[12px] rounded-[8px] text-[12px] font-medium flex items-center justify-center gap-[6px] transition-colors ${focusRing} ${darkMode
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-100 dark:bg-white/[0.06] text-gray-600 dark:text-gray-300'
                                }`}
                        >
                            <Icons.Moon className="w-[14px] h-[14px]" /> 暗黑
                        </button>
                    </div>
                </div>

                {/* 漲跌配色慣例 */}
                <div className="px-[14px] py-[10px] border-b border-gray-100 dark:border-white/[0.06] space-y-[8px]">
                    <div className="text-[12px] text-gray-500 dark:text-gray-400 font-medium">漲跌配色慣例</div>
                    <div className="grid grid-cols-2 gap-[8px]">
                        <button
                            type="button"
                            onClick={() => setColorScheme('green-up')}
                            className={`py-[6px] px-[8px] rounded-[8px] text-[12px] font-medium transition-colors ${focusRing} ${colorScheme === 'green-up'
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-100 dark:bg-white/[0.06] text-gray-600 dark:text-gray-300'
                                }`}
                        >
                            綠漲紅跌 (美/港)
                        </button>
                        <button
                            type="button"
                            onClick={() => setColorScheme('red-up')}
                            className={`py-[6px] px-[8px] rounded-[8px] text-[12px] font-medium transition-colors ${focusRing} ${colorScheme === 'red-up'
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-100 dark:bg-white/[0.06] text-gray-600 dark:text-gray-300'
                                }`}
                        >
                            紅漲綠跌 (台/陸)
                        </button>
                    </div>
                </div>

                {/* API 語言 */}
                <div className="px-[14px] py-[10px] border-b border-gray-100 dark:border-white/[0.06] space-y-[8px]">
                    <div className="text-[12px] text-gray-500 dark:text-gray-400 font-medium">API 語言</div>
                    <div className="grid grid-cols-3 gap-[6px]">
                        {Object.values(LANGUAGES).map((lang) => (
                            <button
                                key={lang.code}
                                type="button"
                                onClick={() => { setLanguage(lang.code); onClose(); }}
                                className={`py-[6px] rounded-[8px] text-[12px] font-medium transition-colors ${focusRing} ${language === lang.code
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-gray-100 dark:bg-white/[0.06] text-gray-600 dark:text-gray-300'
                                    }`}
                            >
                                {lang.label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* 字型大小 (50%-200%) */}
                <div className="px-[14px] py-[10px] border-b border-gray-100 dark:border-white/[0.06] space-y-[8px]">
                    <div className="text-[12px] text-gray-500 dark:text-gray-400 font-medium">字型大小</div>
                    <div className="flex items-center justify-between gap-[12px]">
                        <button
                            type="button"
                            onClick={() => setFontSizePercent((p) => Math.max(50, p - 10))}
                            disabled={fontSizePercent <= 50}
                            className={`w-[36px] h-[32px] rounded-[8px] bg-gray-100 dark:bg-white/[0.06] font-bold text-[14px] hover:bg-gray-200 dark:hover:bg-white/[0.12] disabled:opacity-40 ${focusRing}`}
                            aria-label="縮小字型"
                        >
                            −
                        </button>
                        <button
                            type="button"
                            onClick={() => setFontSizePercent(100)}
                            className={`font-mono-num font-bold text-[14px] px-[6px] py-[2px] rounded-[6px] hover:text-blue-500 ${focusRing}`}
                            title="點擊重置為 100%"
                        >
                            {fontSizePercent}%
                        </button>
                        <button
                            type="button"
                            onClick={() => setFontSizePercent((p) => Math.min(200, p + 10))}
                            disabled={fontSizePercent >= 200}
                            className={`w-[36px] h-[32px] rounded-[8px] bg-gray-100 dark:bg-white/[0.06] font-bold text-[14px] hover:bg-gray-200 dark:hover:bg-white/[0.12] disabled:opacity-40 ${focusRing}`}
                            aria-label="放大字型"
                        >
                            +
                        </button>
                    </div>
                </div>

                <div className="p-[12px]">
                    <button
                        type="button"
                        onClick={() => { onResetAll(); onClose(); }}
                        className="w-full py-[8px] rounded-[8px] bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 text-[12px] font-semibold transition-colors flex items-center justify-center gap-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                    >
                        <Icons.Refresh className="w-[14px] h-[14px]" /> 重置所有設定
                    </button>
                </div>
            </div>
        </>
    );
};
