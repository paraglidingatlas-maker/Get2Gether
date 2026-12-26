"""Reads the owner's one Google calendar and writes assets/availability.json for the website.

The owner marks each hall with an event colour. tools/owner-calendar.gs runs in the owner's Google account
and sends dates and colours only. Its address is the GitHub secret CALENDAR_URL.
The run log and this repository are public: never print the address.

Which hall a booking uses: a hall name in the title, otherwise the colour, otherwise the whole venue.

Output: {"dates": {"2027-06-12": 0, "2027-06-19": 200}}
  0 = every hall is booked; 400 / 100 = largest hall still free. Dates with Mahal free are left out.
"""
import json, os, sys, urllib.error, urllib.request
from collections import Counter
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

# Google's colour number -> hall(s): red (Tomato) = Mahal, blue (Peacock) = Nordlys, yellow (Banana) = Lotus.
COLOURS = {"11": ["MAHAL"], "7": ["NORDLYS"], "5": ["LOTUS"]}

# Hall names since 26 Dec 2026: MAHAL = Royal Banquet, NORDLYS = Celebration Hub. The old words are kept as codes here.
NEW = {"ROYAL BANQUET": "MAHAL", "CELEBRATION HUB": "NORDLYS"}

# False until the Google calendar has been compared with the old site's bookings. While False, the job only reports,
# and the website keeps the dates taken from the old site's backup of 21 Dec 2026 (assets/availability.json).
CHECKED = False

HALLS = {"MAHAL": 1000, "NORDLYS": 400, "LOTUS": 100}
NAMES = {"": "no colour of its own", "1": "Lavender", "2": "Sage", "3": "Grape", "4": "Flamingo", "5": "Banana", "6": "Tangerine",
         "7": "Peacock", "8": "Graphite", "9": "Blueberry", "10": "Basil", "11": "Tomato"}
NIGHT_ENDS = 8  # a party that ends before 08:00 does not block the next day
OUT = "assets/availability.json"


def fetch(url):
    if not url.startswith("https://script.google.com/"):
        raise ValueError("the address must start with https://script.google.com/ and end with /exec")
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "get2gether-calendar-sync"}), timeout=90) as r:
        text = r.read().decode("utf-8", "replace")
    try:
        return json.loads(text)["bookings"]
    except Exception:
        raise ValueError("the address does not answer with bookings; check that 'Who has access' is 'Anyone'") from None


def days(b):
    start, end = b["start"], b["end"]
    first, last = date.fromisoformat(start[:10]), date.fromisoformat(end[:10])
    if "T" not in start:
        last = max(first, last - timedelta(days=1))  # all day: ends at midnight the day after
    elif last > first and int(end[11:13]) < NIGHT_ENDS:
        last -= timedelta(days=1)
    return [first + timedelta(days=i) for i in range((last - first).days + 1)]


def build(bookings, today, colours):
    taken = {}
    for b in bookings:
        if b["ignore"]:
            continue
        halls = [NEW.get(h.upper(), h.upper()) for h in b["halls"]] or colours.get(b["colour"]) or list(HALLS)
        for d in days(b):
            if d >= today:
                taken.setdefault(d, set()).update(halls)
    out = {}
    for d in sorted(taken):
        free = max([size for h, size in HALLS.items() if h not in taken[d]], default=0)
        if free < HALLS["MAHAL"]:
            out[d.isoformat()] = free
    return out


def main():
    url = os.environ.get("CALENDAR_URL", "").strip()
    if not url:
        print("::notice::The calendar is not connected yet (CALENDAR_URL is not saved). The website is unchanged.")
        return 0
    try:
        bookings = fetch(url)
        today = datetime.now(ZoneInfo("Europe/Oslo")).date()
        dates = build(bookings, today, COLOURS)
    except urllib.error.HTTPError as e:
        print(f"::error::Google answered {e.code}. The dates already on the website are kept.")
        return 1
    except Exception as e:  # never print an unknown error: it could hold the address
        why = str(e) if type(e) is ValueError and str(e).startswith("the address") else type(e).__name__
        print(f"::error::The calendar could not be read ({why}). The dates already on the website are kept.")
        return 1
    for c, n in Counter(b["colour"] for b in bookings if not b["ignore"]).most_common():
        print(f"Colour {NAMES.get(c, 'custom')} ({c or '-'}): {n} events -> {' + '.join(COLOURS.get(c, [])) or 'whole venue'}")
    print(f"Fully booked dates: {sum(v == 0 for v in dates.values())}. Dates with only a smaller hall free: {sum(v > 0 for v in dates.values())}.")
    try:
        with open(OUT) as f:
            site = json.load(f)["dates"]
        print("On the website but not taken in Google:", ", ".join(d for d in site if d not in dates and d >= today.isoformat()) or "none")
        print("Different hall in Google (website -> Google, largest free hall):",
              ", ".join(f"{d} {site[d]} -> {dates[d]}" for d in site if d in dates and site[d] != dates[d]) or "none")
        print("Taken in Google but not on the website:", sum(d not in site for d in dates), "dates")
    except FileNotFoundError:
        pass
    if not CHECKED:
        print("::notice::Connected, but not checked yet. The website is unchanged.")
        return 0
    with open(OUT, "w") as f:
        json.dump({"dates": dates}, f, indent=0)
        f.write("\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
