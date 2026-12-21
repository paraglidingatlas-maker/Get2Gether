"""Reads the venue's Google calendars and writes assets/availability.json for the website.

Only dates and free capacity are written. Titles, names and addresses never leave this script:
nothing from an event is printed, because the run log and this repository are public.

Calendar addresses come from the GitHub secrets CAL_MAHAL, CAL_NORDLYS, CAL_LOTUS and/or CAL_ALL.
CAL_ALL is one shared calendar: the hall is read from the event title. No hall name = whole venue booked.

Output: {"dates": {"2027-06-12": 0, "2027-06-19": 200}}
  0 = every hall is booked; 200 / 100 = largest hall still free. Dates with Mahal free are left out.
"""
import json, os, re, sys, urllib.error, urllib.request
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import icalendar
import recurring_ical_events

OSLO = ZoneInfo("Europe/Oslo")
HALLS = {"MAHAL": 1000, "NORDLYS": 200, "LOTUS": 100}
MONTHS_AHEAD_DAYS = 1100
NIGHT_ENDS = 8  # a party that ends before 08:00 does not block the next day
NOT_A_BOOKING = re.compile(r"\b(visning|viewing|befaring|avlyst|kansellert|cancelled|canceled)\b", re.I)
OUT = "assets/availability.json"


def fetch(url):
    if url.startswith("webcal://"):
        url = "https://" + url[len("webcal://"):]
    if not url.startswith("https://"):
        raise ValueError("the address does not start with https://")
    req = urllib.request.Request(url, headers={"User-Agent": "get2gether-calendar-sync"})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read()
    if b"BEGIN:VCALENDAR" not in data[:200]:
        raise ValueError("the address does not return a calendar (use the 'Secret address in iCal format')")
    return data


def event_days(ev):
    start = ev["DTSTART"].dt
    end = ev["DTEND"].dt if "DTEND" in ev else None
    if end is None and "DURATION" in ev:
        end = start + ev["DURATION"].dt
    if not isinstance(start, datetime):  # all day; the end date is not included
        last = max(start, (end or start + timedelta(days=1)) - timedelta(days=1))
        first = start
    else:
        local = lambda d: d.astimezone(OSLO) if d.tzinfo else d.replace(tzinfo=OSLO)
        s, e = local(start), local(end or start)
        first, last = s.date(), e.date()
        if last > first and e.hour < NIGHT_ENDS:
            last -= timedelta(days=1)
    return [first + timedelta(days=i) for i in range((last - first).days + 1)]


def booked_days(data, today, hall=None):
    """Yields (day, halls booked) for every booking in one calendar."""
    cal = icalendar.Calendar.from_ical(data)
    # start a little early so that bookings running over several days are included
    for ev in recurring_ical_events.of(cal).between(today - timedelta(days=31), today + timedelta(days=MONTHS_AHEAD_DAYS)):
        title = str(ev.get("SUMMARY", ""))
        if str(ev.get("STATUS", "")).upper() == "CANCELLED" or NOT_A_BOOKING.search(title):
            continue
        halls = {hall} if hall else {h for h in HALLS if h.lower() in title.lower()} or set(HALLS)
        for d in event_days(ev):
            if d >= today:
                yield d, halls


def build(calendars, today):
    taken = {}
    for data, hall in calendars:
        for d, halls in booked_days(data, today, hall):
            taken.setdefault(d, set()).update(halls)
    out = {}
    for d in sorted(taken):
        free = max([size for h, size in HALLS.items() if h not in taken[d]], default=0)
        if free < HALLS["MAHAL"]:
            out[d.isoformat()] = free
    return out


def main():
    names = ["CAL_" + h for h in HALLS] + ["CAL_ALL"]
    urls = {n: os.environ.get(n, "").strip() for n in names}
    for n in names:
        print(f"{n}: {'saved' if urls[n] else 'not saved'}")
    if not any(urls.values()):
        print("::notice::No calendar is connected yet. The website is unchanged.")
        return 0
    calendars, failed = [], False
    for n, url in urls.items():
        if not url:
            continue
        try:
            data = fetch(url)
            icalendar.Calendar.from_ical(data)
            calendars.append((data, None if n == "CAL_ALL" else n[4:]))
        except urllib.error.HTTPError as e:
            failed = True
            print(f"::error::{n}: Google answered {e.code}. Check that the secret address is still valid.")
        except Exception as e:  # never print the message of an unknown error: it could hold the address
            failed = True
            why = str(e) if type(e) is ValueError and str(e).startswith("the address") else type(e).__name__
            print(f"::error::{n}: could not be read ({why}).")
    if failed:
        print("The dates already on the website are kept.")
        return 1
    try:
        dates = build(calendars, datetime.now(OSLO).date())
    except Exception as e:
        print(f"::error::A calendar could not be understood ({type(e).__name__}). The dates already on the website are kept.")
        return 1
    print(f"Fully booked dates: {sum(v == 0 for v in dates.values())}. Dates with only a smaller hall free: {sum(v > 0 for v in dates.values())}.")
    with open(OUT, "w") as f:
        json.dump({"dates": dates}, f, indent=0)
        f.write("\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
