/**
 * Get2Gether: tells the website which dates are booked.
 * Runs in the owner's own Google account. It only reads the calendar and changes nothing.
 * It sends dates, the event colour and the hall name (if the title has one). Never titles, names or notes.
 */

// Leave empty to use the main calendar. If bookings are in another calendar, write its exact name between the quotes.
var CALENDAR_NAME = '';

function doGet() {
  var cal = CALENDAR_NAME ? CalendarApp.getCalendarsByName(CALENDAR_NAME)[0] : CalendarApp.getDefaultCalendar();
  var day = 24 * 60 * 60 * 1000, now = Date.now(), zone = Session.getScriptTimeZone();
  var bookings = cal.getEvents(new Date(now - 31 * day), new Date(now + 1100 * day)).map(function (e) {
    var title = e.getTitle().toLowerCase(), allDay = e.isAllDayEvent();
    var show = function (d) {
      return allDay ? Utilities.formatDate(d, zone, 'yyyy-MM-dd') : Utilities.formatDate(d, 'Europe/Oslo', "yyyy-MM-dd'T'HH:mm");
    };
    return {
      start: show(e.getStartTime()),
      end: show(e.getEndTime()),
      colour: String(e.getColor() || ''),
      halls: ['mahal', 'nordlys', 'lotus', 'royal banquet', 'celebration hub'].filter(function (h) { return title.indexOf(h) > -1; }),
      ignore: /(^|[^a-zæøå])(visning|viewing|befaring|avlyst|kansellert|cancelled|canceled)([^a-zæøå]|$)/.test(title)
    };
  });
  return ContentService.createTextOutput(JSON.stringify({ bookings: bookings })).setMimeType(ContentService.MimeType.JSON);
}
