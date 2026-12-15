export const RANK_API_PAGE_SIZE = 300; // 上游 lbkrs 排行介面單次請求上限為 300 筆

const RANK_INDICATORS_QUERY = [
    'last_done', 'chg', 'change', 'total_amount', 'total_balance',
    'five_min_chg', 'turnover_rate', 'amplitude', 'volume_rate', 'depth_rate',
    'pb_ttm', 'market_cap', 'five_day_chg', 'ten_day_chg', 'twenty_day_chg',
    'this_year_chg', 'half_year_chg', 'industry',
].map((ind) => `indicators[]=${ind}`).join('&');

export const buildMarketRankPath = (marketId, offset = 0, limit = RANK_API_PAGE_SIZE) =>
    `/api/forward/newmarket/revision/rank/pc/list?key=all&market=${marketId}&${RANK_INDICATORS_QUERY}&sort_indicator=total_balance&order=desc&offset=${offset}&limit=${limit}`;

export const MARKETS = {
    US: {
        id: 'US',
        label: '美股',
        flag: '🇺🇸',
        shortLabel: 'US',
        currency: 'USD',
        limit: 900,
        path: buildMarketRankPath('US', 0, RANK_API_PAGE_SIZE),
    },
    HK: {
        id: 'HK',
        label: '港股',
        flag: '🇭🇰',
        shortLabel: 'HK',
        currency: 'HKD',
        limit: 300,
        path: buildMarketRankPath('HK', 0, RANK_API_PAGE_SIZE),
    },
};

export const LANGUAGES = {
    'zh-HK': { code: 'zh-HK', label: '繁', name: '繁體中文' },
    'zh-CN': { code: 'zh-CN', label: '簡', name: '简体中文' },
    'en': { code: 'en', label: 'Eng', name: 'English' },
};

export const DEFAULT_LANGUAGE = 'zh-HK';

export const TIME_RANGES = [
    { label: '1D', key: '1', idx: 1 },
    { label: '5D', key: '12', idx: 12 },
    { label: '10D', key: '13', idx: 13 },
    { label: '1M', key: '14', idx: 14 },
    { label: '6M', key: '16', idx: 16 },
    { label: 'YTD', key: '15', idx: 15 },
];

export const IND_IDX = {
    PRICE: 0,
    CHG_1D: 1,
    CHANGE: 2,
    AMOUNT: 3,
    BALANCE: 4, // 成交額 (Turnover Value)
    CHG_5MIN: 5,
    TURNOVER: 6,
    AMP: 7,
    VOL_RATE: 8,
    DEPTH: 9,
    PB: 10, // 上游參數名為 pb_ttm，實際回傳市盈率 P/E (TTM)
    MCAP: 11,
    CHG_5D: 12,
    CHG_10D: 13,
    CHG_1M: 14,
    CHG_YTD: 15,
    CHG_6M: 16,
    INDUSTRY: 17,
};

// 開發環境由 Vite proxy 處理，正式環境由 Cloudflare Worker 處理
export const API = {
    lbkrs: (path) => `/api/lbkrs${path}`,
    feargreed: (path) => `/api/feargreed${path}`,
};

export const CHART_APIS = {
    '1D': (id) => `/api/forward/v5/quote/stock/timeshares?counter_id=${id}&trade_session=0`,
    '5D': (id) => `/api/forward/quote/stock/mutitimeshares?counter_id=${id}&merge_minute=0`,
    'KLINE': (id) => `/api/forward/v3/quote/kline?counter_id=${id}&line_num=260&line_type=1000`,
};

export const KLINE_SLICE_MAP = { '1M': 24, '3M': 65, '6M': 130, '1Y': 260 };

export const CHART_RANGES = ['1D', '5D', '1M', '3M', '6M', '1Y'];

export const DETAIL_API = (id) => `/api/forward/v3/quote/stock/detail?counter_id=${id}`;

export const FG_RANGES = [
    { min: 0, max: 19, label: '極度恐懼', color: '#ef4444' },
    { min: 20, max: 39, label: '恐懼', color: '#f97316' },
    { min: 40, max: 59, label: '中性', color: '#eab308' },
    { min: 60, max: 79, label: '貪婪', color: '#84cc16' },
    { min: 80, max: 100, label: '極度貪婪', color: '#22c55e' },
];

export const FG_LOOKBACK_RANGES = [
    { id: '1M', label: '近1月' },
    { id: '6M', label: '近6月' },
    { id: '1Y', label: '近1年' },
    { id: '2Y', label: '近2年' },
    { id: 'ALL', label: '全部' },
];

export const DEFAULT_FG_RANGE = '1Y';

export const FEAR_GREED_DIRECT_URL =
    'https://raw.githubusercontent.com/whit3rabbit/fear-greed-data/refs/heads/main/datasets/cnn_fear_greed.csv';

export const CACHE_TTL_MS = 5 * 60 * 1000;
