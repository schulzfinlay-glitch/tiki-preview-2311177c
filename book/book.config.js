// Tiki Tani bookings: every value the booking panel uses.
//
// HOW TO GO LIVE: deploy tools/booking.gs (docs/BOOKINGS.md), then paste its web app
// address into `endpoint` below. While `endpoint` is blank the panel runs in demo mode:
// same rules, saved in this browser only, and a stand-in payment page where no money moves.
//
// Once live, the Google Sheet's Settings tab is the source of truth for every value in
// `settings` (the site reads them from the Sheet), so prices are changed in one place.
//
// s(value) marks a SAMPLE: a round stand-in so the flow can run. The client has not given
// the real figure yet. The panel shows a "sample amount" tag beside each one, and
// listSampleValues() lists every one still marked. v(value) is a confirmed fact.

import '../coaches.data.js'; // the coach list: one file for the Surf page and the booking panel

const v = (value) => ({ value, sample: false });
const s = (value, note) => ({ value, sample: true, note });

export const endpoint = ''; // the Apps Script web app address, ending in /exec

export const settings = {
  'site.name': v('Tiki Tani'),
  'site.whatsapp': v('6281237044501'), // +62 812 3704 4501, digits only for wa.me links
  'site.url': v(''), // the live site address; set it in the Sheet so payments return only there
  'hours.open': v('08:00'), // Bali time, UTC+8
  'hours.close': v('22:00'),
  'closed.dates': v('2027-03-08'), // Nyepi 2027. Commas between dates. Add each year's Nyepi
  'hold.minutes': v(15), // how long a place is held while someone pays
  'book.leadMinutes': s(60, 'How close to the start someone can still book'),
  'book.maxDaysAhead': s(30, 'How far ahead bookings open'),
  'policy.cancel': s('', 'Cancellation and refund rule, in the owner\'s words. Blank: the ticket only says to message on WhatsApp'),

  'lesson.name': v('Surf lesson'),
  'lesson.unit': v('person'),
  'lesson.minutes': s(120, 'Lesson length'),
  'lesson.firstStart': s('08:00', 'First lesson of the day'),
  'lesson.lastStart': s('16:00', 'Last lesson of the day'),
  'lesson.capacity': s(4, 'People one coach takes at a time'),
  'lesson.travelMinutes': s(120, 'Minutes a coach needs between lessons in different areas'),
  'lesson.maxQty': s(4, 'Most people in one booking'),
  'lesson.price': s(500000, 'Lesson price per person, rupiah'),
  'lesson.deposit': s(100000, 'Deposit per person, rupiah'),

  // The two places people can surf. The coaches themselves are in coaches.data.js.
  'area.canggu.name': v('Canggu'),
  'area.canggu.line': v('Sand at Berawa, right by the bar.'),
  'area.canggu.meet': v('Tiki Tani, Berawa Beach, Canggu'),
  'area.uluwatu.name': v('Uluwatu'),
  'area.uluwatu.line': v('Reef breaks, down on the Bukit.'),
  'area.uluwatu.meet': s('', 'Where people meet their coach. Blank: the ticket says to message on WhatsApp'),

  'board.name': v('Surfboard hire'),
  'board.unit': v('board'),
  'board.minutes': s(120, 'Length of one hire'),
  'board.firstStart': s('08:00', 'First hire of the day'),
  'board.lastStart': s('16:00', 'Last hire of the day'),
  'board.capacity': s(10, 'Boards that can be out at once'),
  'board.maxQty': s(4, 'Most boards in one booking'),
  'board.price': s(100000, 'Hire price per board, rupiah'),
  'board.deposit': s(50000, 'Deposit per board, rupiah'),

  'bbq.name': v('BBQ table'),
  'bbq.unit': v('table'),
  'bbq.minutes': s(120, 'How long a table is kept'),
  'bbq.days': s('Fri', 'Days the BBQ is on (their Instagram says every Friday)'),
  'bbq.firstStart': s('12:00', 'First BBQ sitting'),
  'bbq.lastStart': s('20:00', 'Last BBQ sitting'),
  'bbq.capacity': s(5, 'BBQ tables per sitting'),
  'bbq.seats': s(6, 'Seats at one table'),
  'bbq.maxQty': s(12, 'Most people in one booking'),
  'bbq.price': v(0), // 0 = no fixed price: food and drinks are paid at the table
  'bbq.deposit': s(200000, 'Deposit per table, rupiah'),
};

export const coaches = globalThis.TIKI_COACHES || [];

/** Every value still marked sample: [{ key, value, note }]. Reads this file (demo mode).
 *  For the values the live Sheet still marks sample, use TikiBook.samples() from book.js. */
export function listSampleValues(from = settings) {
  return Object.keys(from).filter((k) => from[k].sample)
    .map((key) => ({ key, value: from[key].value, note: from[key].note || '' }));
}
