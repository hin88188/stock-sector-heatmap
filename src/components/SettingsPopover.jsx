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

    return (
        <>
            <div className="fixed inset-0 z-[70]" onClick={onClose} />
            <div
                className="absolute top-full right-0 mt-2 w-72 rounded-xl bg-white dark:bg-[#141923] border border-gray-200 dark:border-white/10 shadow-2xl z-[75] overflow-hidden text-gray-800 dark:text-gray-200"
                style={{ fontSize: '13px' }}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="px-4 py-3 border-b border-gray-200 dark:border-white/[0.08] flex items-center justify-between">
                    <span className="font-bold">顯示與偏好設定</span>
                    <button
                        onClick={onClose}
                        className="p-1 rounded hover:bg-gray-100 dark:hover:bg-white/10 text-gray-500"
                        aria-label="關閉設定"
                    >
                        <Icons.Close />
                    </button>
                </div>

                {/* 外觀模式 */}
                <div className="px-4 py-3 border-b border-gray-100 dark:border-white/[0.06] space-y-2">
                    <div className="text-xs text-gray-500 dark:text-gray-400 font-medium">外觀模式</div>
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            onClick={() => setDarkMode(false)}
                            className={`py-1.5 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${!darkMode
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-100 dark:bg-white/[0.06] text-gray-600 dark:text-gray-300'
                                }`}
                        >
                            <Icons.Sun className="w-3.5 h-3.5" /> 明亮
                        </button>
                        <button
                            onClick={() => setDarkMode(true)}
                            className={`py-1.5 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${darkMode
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-100 dark:bg-white/[0.06] text-gray-600 dark:text-gray-300'
                                }`}
                        >
                            <Icons.Moon className="w-3.5 h-3.5" /> 暗黑
                        </button>
                    </div>
                </div>

                {/* 漲跌配色慣例 */}
                <div className="px-4 py-3 border-b border-gray-100 dark:border-white/[0.06] space-y-2">
                    <div className="text-xs text-gray-500 dark:text-gray-400 font-medium">漲跌配色慣例</div>
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            onClick={() => setColorScheme('green-up')}
                            className={`py-1.5 px-2 rounded-lg text-xs font-medium transition-colors ${colorScheme === 'green-up'
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-100 dark:bg-white/[0.06] text-gray-600 dark:text-gray-300'
                                }`}
                        >
                            綠漲紅跌 (美/港)
                        </button>
                        <button
                            onClick={() => setColorScheme('red-up')}
                            className={`py-1.5 px-2 rounded-lg text-xs font-medium transition-colors ${colorScheme === 'red-up'
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-100 dark:bg-white/[0.06] text-gray-600 dark:text-gray-300'
                                }`}
                        >
                            紅漲綠跌 (台/陸)
                        </button>
                    </div>
                </div>

                {/* API 語言 */}
                <div className="px-4 py-3 border-b border-gray-100 dark:border-white/[0.06] space-y-2">
                    <div className="text-xs text-gray-500 dark:text-gray-400 font-medium">API 語言</div>
                    <div className="grid grid-cols-3 gap-1.5">
                        {Object.values(LANGUAGES).map((lang) => (
                            <button
                                key={lang.code}
                                onClick={() => { setLanguage(lang.code); onClose(); }}
                                className={`py-1.5 rounded-lg text-xs font-medium transition-colors ${language === lang.code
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
                <div className="px-4 py-3 border-b border-gray-100 dark:border-white/[0.06] space-y-2">
                    <div className="text-xs text-gray-500 dark:text-gray-400 font-medium">字型大小</div>
                    <div className="flex items-center justify-between gap-3">
                        <button
                            onClick={() => setFontSizePercent((p) => Math.max(50, p - 10))}
                            disabled={fontSizePercent <= 50}
                            className="w-9 h-8 rounded-lg bg-gray-100 dark:bg-white/[0.06] font-bold hover:bg-gray-200 dark:hover:bg-white/[0.12] disabled:opacity-40"
                        >
                            −
                        </button>
                        <button
                            onClick={() => setFontSizePercent(100)}
                            className="font-mono-num font-bold text-sm hover:text-blue-500"
                            title="點擊重置為 100%"
                        >
                            {fontSizePercent}%
                        </button>
                        <button
                            onClick={() => setFontSizePercent((p) => Math.min(200, p + 10))}
                            disabled={fontSizePercent >= 200}
                            className="w-9 h-8 rounded-lg bg-gray-100 dark:bg-white/[0.06] font-bold hover:bg-gray-200 dark:hover:bg-white/[0.12] disabled:opacity-40"
                        >
                            +
                        </button>
                    </div>
                </div>

                <div className="p-3">
                    <button
                        onClick={() => { onResetAll(); onClose(); }}
                        className="w-full py-2 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                    >
                        <Icons.Refresh className="w-3.5 h-3.5" /> 重置所有設定
                    </button>
                </div>
            </div>
        </>
    );
};
