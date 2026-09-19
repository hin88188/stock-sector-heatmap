# Stock Sector Heatmap

A visual dashboard displaying US and HK stock market sector performance, market breadth, and investor sentiment indices.

## Language

**恐懼與貪婪指數 (Fear & Greed Index)**:
An investor sentiment index ranging from 0 to 100 measuring whether the US stock market is driven by excessive fear or greed.
_Avoid_: Market emotion index, Sentiment score

**情緒評級區間 (Sentiment Rating Ranges)**:
The five canonical 20-point sentiment categories: 極度恐懼 (0-19), 恐懼 (20-39), 中性 (40-59), 貪婪 (60-79), 極度貪婪 (80-100).
_Avoid_: Emotional level, Risk grade

**恐貪歷史回溯 (Historical Lookback Points)**:
The comparative sentiment points for previous trading day (昨天), one week prior (上週), and one month prior (上月), resolved by calendar-day lookup on the trading day time series.
_Avoid_: Past scores, Previous close (for 7d/30d)

**恐貪數據源 (Fear & Greed Data Source)**:
The upstream data provider, sourced from the daily GitHub Actions archive (`whit3rabbit/fear-greed-data` syncing official CNN graphdata) delivered via reverse proxy with client-side fallback.
_Avoid_: CNN API directly, Feargreedmeter API
