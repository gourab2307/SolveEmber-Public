# Unified dashboard activity rules

- SolveEmber dates come from completed submissions and use `Asia/Kolkata`.
- LeetCode dates come from imported LeetHub solution commit timestamps and use `Asia/Kolkata`.
- GitHub dates are the `date` values supplied by GitHub's official contribution calendar. They are not converted to `Asia/Kolkata`; joining the displayed date labels can differ from joining exact instants near midnight.
- An active day is a date with at least one event in any available source. The Overview active-day count uses the union of dates in its displayed rolling twelve-month window. Current streak runs backward from today, or yesterday when today has no activity. Longest streak is the longest consecutive run in the displayed period.
- Heatmap intensity is `min(4, SolveEmber completed submissions + max(LeetHub solution commits, official GitHub contributions))`. GitHub may already include the LeetHub commit, so this value is a visual scale, not a count of distinct events. Tooltips display each source's count separately.
- Official GitHub contributions are never added to problem-solving totals. Without an explicit verified mapping between SolveEmber problem IDs and LeetCode problem IDs, the dashboard gives a lower bound of `max(SolveEmber unique solved, LeetCode unique solved)`. Difficulty totals show platform problem records and may contain cross-platform overlap.
- Recent activity omits tracked development commits marked as LeetHub-generated or having the same SHA as a displayed LeetHub solution. GitHub's official calendar does not provide individual event records for the feed.
- When a source is disconnected or unavailable, available sources remain visible and missing activity is not invented. The official GitHub calendar is cached server-side for fifteen minutes.
