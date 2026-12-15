# AGA Mobile — Events API V1 integration guide

Multi-schedule update · 15 December 2026

One event can now contain several sessions. Keep one card per event, use `schedules[schedule_index]` for the featured session, and show the complete `schedules` array on the detail screen. A gap between two sessions is time off, even if they fall on consecutive days.

## Requests

Use the app's existing API host. Send both headers on every request, including subsequent pages.

```http
Accept: application/json
X-Municipality-Slug: gasan-4905
```

| GET endpoint                        | Response                                                                                                  |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `/api/v1/events?page=1&per_page=20` | Paginated list. Read `data[]`, `links`, and `meta`. Each item has an `excerpt`.                           |
| `/api/v1/events/{event}`            | One event under `data`. Use the list item's ULID as `{event}`. The full `description` replaces `excerpt`. |

These public reads require no admin token. The server returns published, non-deleted events in the selected municipality. A missing municipality context or unavailable event can return HTTP 404. If a saved event link returns 404, show an unavailable message and refresh the list.

Request pages starting at 1. The default page size is 20 and the server caps it at 50. Send the chosen `per_page` on each request. Use `meta.current_page` and `meta.last_page` to stop paging. Preserve server order, which uses each event's latest scheduled start descending, then ID descending. The featured session may be earlier than the last scheduled session.

## Example detail response

Illustrative response before the first session begins. Use the same schedule decoder for list items and details.

```json
{
    "data": {
        "id": "01M06GE6B9N85E79W5BNNNM5Z2",
        "title": "Municipal Festival",
        "type": { "value": "festival", "label": "Festival" },
        "description": "Join us for two days of community activities.",
        "schedule_status": "upcoming",
        "schedule_index": 0,
        "start_datetime": "Dec 20, 2026 8:00 AM",
        "end_datetime": "Dec 20, 2026 5:00 PM",
        "start_datetime_iso": "2026-12-20T08:00:00+08:00",
        "end_datetime_iso": "2026-12-20T17:00:00+08:00",
        "schedules": [
            {
                "start_date": "2026-12-20",
                "end_date": "2026-12-20",
                "start_time": "08:00:00",
                "end_time": "17:00:00",
                "is_all_day": false
            },
            {
                "start_date": "2026-12-21",
                "end_date": "2026-12-21",
                "start_time": "09:00:00",
                "end_time": "18:00:00",
                "is_all_day": false
            }
        ],
        "location_name": "Municipal Plaza",
        "banner_url": null,
        "created_at": "Dec 15, 2026 10:00 AM"
    }
}
```

## Choosing the featured session

The server calculates status at request time in **Asia/Manila (UTC+8)**. Sessions are ordered by start time. The integer `schedule_index` is zero-based and can change when the app refreshes. Use the event ID for navigation.

| Status     | Selected session                                    | Suggested display                                           |
| ---------- | --------------------------------------------------- | ----------------------------------------------------------- |
| `ongoing`  | Active session, including its start and end seconds | Happening now                                               |
| `upcoming` | Earliest future session when none is active         | Starts at… or Resumes at… if the index is greater than zero |
| `past`     | Last session when all sessions have finished        | Ended                                                       |

For the festival above, at 5 PM on December 20 the first session is still ongoing. At 5:00:01 PM the status becomes `upcoming` and the index becomes 1. Show “Resumes Dec 21 at 9 AM”. After 6 PM on December 21, the status becomes `past` with index 1. Refresh stale data on app resume and at schedule boundaries.

## Dates, times, and optional fields

- `start_date` and `end_date` are inclusive Manila calendar dates in `YYYY-MM-DD`. Keep date-only values as local calendar dates to avoid timezone shifts.
- `start_time` and `end_time` use 24-hour `HH:mm:ss` in Manila time. Combine each time with its own date. A single row spanning August 18 at 7 PM through August 19 at 7 PM represents one continuous 24-hour event.
- When `is_all_day` is true, both times are null. Show “All day” across the inclusive dates. Give this flag priority over the legacy timestamps.
- When `is_all_day` is false and `end_time` is null, display only the start. This session counts as finished once it starts. A later session can still make the event upcoming.
- Multiple sessions can share a date. Render every session and leave gaps clear on the calendar.
- `location_name` and `banner_url` can be null. Hide empty venue and image areas. Signed banner URLs can expire, so refresh event data before retrying an expired image.
- Use `type.label` for display. Current values of `type.value` are `festival`, `government`, `community`, and `holiday`.

### Example session objects for mobile tests

```json
[
    {
        "start_date": "2026-12-22",
        "end_date": "2026-12-22",
        "start_time": null,
        "end_time": null,
        "is_all_day": true
    },
    {
        "start_date": "2026-12-23",
        "end_date": "2026-12-23",
        "start_time": "07:00:00",
        "end_time": null,
        "is_all_day": false
    }
]
```

## Compatibility and release checks

The existing `start_datetime` and `end_datetime` display strings describe the featured session. Their ISO equivalents carry an explicit UTC offset. Both end fields can be null. Prefer ISO values for timestamp arithmetic.

If an older cached response lacks schedules, the array is empty, or the index is out of bounds, fall back to the top-level datetime fields. If the start is also missing, show “Schedule unavailable”. Avoid indexing an empty array.

Before releasing, test both endpoints against the deployed host. Check the overnight example, the gap between festival sessions, all-day dates, missing end times, and a legacy response. Confirm that the list shows one festival card and that opening it reveals both sessions.
