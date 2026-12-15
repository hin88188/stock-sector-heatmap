# Stock Sector Heatmap

Core domain vocabulary for tracking equity **Market** liquidity, **Sector** rotation, and **Stock** performance across US and Hong Kong equities.

## Market & Structure

**Market**:
A supported equities exchange scope—US equities (美股) or Hong Kong equities (港股)—that defines the active universe of **Stocks** and **Sectors**.
_Avoid_: Exchange, region

**Stock**:
An individual tradable equity or ETF within a **Market**, ranked by **Turnover** and optionally belonging to one **Sector**.
_Avoid_: Ticker, security, item

**Sector**:
A GICS-style industry classification grouping **Stocks** within a **Market**; its performance is the market-cap-weighted average return of its constituent **Stocks** over the selected **Time Range**.
_Avoid_: Industry, group, category

**Time Range**:
The lookback horizon (`1D`, `5D`, `10D`, `1M`, `6M`, `YTD`) used to calculate returns across **Turnover Ranking**, **Sector Ranking**, **Sector Heatmap**, **Relative Strength**, and **Market Breadth**.
_Avoid_: Period, timeframe, interval

**Chart Range**:
The lookback horizon (`1D`, `5D`, `1M`, `3M`, `6M`, `1Y`) used to plot an individual **Stock**'s price chart and period return inside stock detail views, distinct from the global **Time Range**.
_Avoid_: Chart interval, global time range

**Market Snapshot**:
The derived view of a **Market** over an active **Time Range**, unifying its ranked **Sectors**, **Turnover Ranking** baseline order, and **Market Breadth** from a single **Stock** list.
_Avoid_: Market state, processed data

## Views & Rankings

**Turnover Ranking**:
The primary **Stock** list ordered by daily traded value (成交額) descending, surfacing high-liquidity leaders alongside **52-Week Range**, **Volume Rate**, **P/E (TTM)**, **Relative Strength**, and **Sector**.
_Avoid_: Volume list, hot stocks

**Sector Ranking**:
A multi-**Time Range** comparison matrix of all **Sectors** sorted by weighted return descending (強勢排行) or ascending (弱勢排行), with drill-down into constituent **Stocks**.
_Avoid_: Sector list, sector table

**Sector Heatmap**:
A proportional area visualization sizing each **Sector** by combined constituent market capitalization and coloring it by weighted return over the active **Time Range**.
_Avoid_: Heatmap chart, treemap widget

## Indicators & Sentiment

**Relative Strength (RS)**:
The excess return of a **Stock** compared to its **Sector** weighted average return over the same **Time Range** (positive means outperforming peers).
_Avoid_: Alpha, outperformance

**52-Week Range**:
Where a **Stock**'s current price sits between its 52-week low (0%) and 52-week high (100%), clamped to `0%–100%` (and `0%` when the 52-week high equals the 52-week low).
_Avoid_: Yearly range, price position

**Volume Rate**:
The ratio of a **Stock**'s current trading volume pace against its recent historical average volume, highlighting unusual activity.
_Avoid_: Vol ratio, relative volume

**P/E (TTM)**:
Trailing twelve-month price-to-earnings ratio used to gauge a **Stock**'s valuation tier.
_Avoid_: PB, earnings multiple

**Fear & Greed Index**:
A 0–100 composite sentiment indicator ranging from Extreme Fear to Extreme Greed, tracked with historical trends.
_Avoid_: Sentiment score, greed meter

**Sentiment Lookback Range**:
The lookback horizon (`1M`, `6M`, `1Y`, `2Y`, `ALL`) used to filter the historical trend chart and **Index Percentile** inside the **Fear & Greed Index** view, distinct from the global **Time Range** and stock **Chart Range**.
_Avoid_: FG range, sentiment period

**Sentiment Rating Ranges**:
The five canonical 20-point sentiment tiers of the **Fear & Greed Index**: 極度恐懼 (0–19), 恐懼 (20–39), 中性 (40–59), 貪婪 (60–79), and 極度貪婪 (80–100).
_Avoid_: Emotional level, risk grade

**Historical Lookback Points**:
The comparative **Fear & Greed Index** checkpoints for previous trading day (昨天), one week prior (上週), and one month prior (上月), sourced directly from upstream index checkpoints or resolved by calendar-day lookup on the trading-day series when falling back to historical CSV data.
_Avoid_: Past scores, previous close for 7d/30d

**Index Percentile**:
The percentage of historical trading days within the selected lookback period whose **Fear & Greed Index** reading was lower than the current value.
_Avoid_: Historical rank, sentiment percentile

**Market Breadth**:
The count and return-bucket distribution (`≤-7%` to `≥7%`) of advancing, flat, and declining **Stocks** across the active **Market** and **Time Range**.
_Avoid_: Advance/decline, market ratio
