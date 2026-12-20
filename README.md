# wiki-plugin-rcncalendar

A community calendar on a Federated Wiki page. It shows a month as a list or a small grid. Click an event to read about it.

The whole calendar is kept in the wiki page. **Open to view or change ↗** opens it in the RCN Calendar, in its own tab. **↩ Save to wiki** there puts it back. Forking the page takes the calendar with it.

## Install

```
npm install -g wiki-plugin-rcncalendar
```

Restart the wiki. The Factory then offers **RCN Calendar**.

## What to write in the item

Double-click the item, away from its buttons, to edit its text. The first line is the caption. These lines are optional, one to a line, with the first word in capitals:

- `FROM https://…/superior-calendar.html` reads a calendar kept somewhere else, each time the page opens. It can be a saved calendar page or a `.calendar.json` file. The site that holds it must let other pages read it. Wiki asset folders do.
- `SHOW Leo's` opens on one of the calendar's sets of events. The reader can still choose the others.
- `VIEW month` opens on the grid. Otherwise it opens on the list.
- `MONTH 2026-12` opens on that month. Otherwise it opens on this month, or on the next month that has events.

Below those lines the calendar lists its events in words, so the wiki's search finds them. That list is written again at every save.

## Two ways to keep a calendar

- **In the page** (`item.calendar`). Best for a calendar kept by the page's owner. Every save also goes into the page's history, so a very large calendar, with hundreds of events, makes a heavy page.
- **From an address** (`FROM`). Best for showing someone else's calendar, or a very large one. Its owner sees **Keep a copy on this page**, which turns it into the first kind.

A visitor who is not the page's owner can open the calendar and try changes. Saving then keeps them in that visitor's own browser, as with any wiki edit.

## Which copy of the tool opens

On a wiki on your own computer (`localhost`), the working copy on port 8765. Elsewhere, the shared copy at `https://ndcgroup.relocalizecreativity.net/assets/calendar/empty-calendar.html`. An item's `tool` field can name another. The tool must be version 1.4 or later.

## Not there yet

Walks play in the full calendar, not on the page. The calendar does not yet follow the timeline, map and drawing items beside it.

## Tests

`npm test`

MIT licence. Marc Pierson and Claude Opus 5.5 · December 2026
