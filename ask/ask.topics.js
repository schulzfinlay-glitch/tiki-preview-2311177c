// Tiki Tani ask panel: every topic, question and sentence. Edit the wording here; ask.js does the rest.
//
// The visitor answers a few questions and the panel writes a WhatsApp message in their voice:
//   GREETING + opens + (about the note) + one sentence per answered question + ends
//
// A topic
//   label   the small line above the heading        title  the heading        intro  one line under it
//   opens   the first sentence of the message       ends   the last one, asked by one person
//   endsWe  the last one when there is more than one of them (optional)
//   needsOne  ids where at least one must be answered, with needsOneText as the message shown
//
// A question
//   id, label, hint, required, need (the words shown when a required answer is missing)
//   kind 'one'     tap one.    options: { label, say, we }  say: one person's sentence, we: when there are more
//   kind 'some'    tap any.    options: { label, say }      say: "I'd like to join {}." with the options listed
//   kind 'count'   plus and minus.  one: the sentence for 1, many: the sentence for more ({} is the number)
//   kind 'date'    a day, never one that has passed in Bali.  say: "... {}."
//   kind 'stay'    arrive and leave.  say: from only, sayBoth: with {} and {to}
//   kind 'months'  the next twelve months, tap any.  say: "I'm free in {}."
//   kind 'text'    one line.   kind 'long'  a few lines.     say: "... {}."
// noteInto on a topic: a button's data-ask-note starts off this answer, instead of "It's about: ...".
// A button can also fill answers in: data-ask-fields='{"name":"...","area":"..."}', keyed by question id.
// The Partners page sends name, kind and area, so keep those three ids.
// An option with hintBook shows that line with a button to the booking panel.

export const WHATSAPP = '6281237044501', WHATSAPP_NICE = '+62 812 3704 4501';
export const GREETING = 'Hi Tiki Tani, ';
export const NOTE = 'It\'s about: {}.';

const level = (label) => ({
  id: 'level', label, kind: 'one', required: true, need: 'Pick the closest one.',
  options: [
    { label: 'First timer', say: 'I\'ve never surfed before.', we: 'We\'ve never surfed before.' },
    { label: 'I can stand up', say: 'I can stand up on a board.', we: 'We can stand up on a board.' },
    { label: 'I surf unbroken waves', say: 'I already surf unbroken waves.', we: 'We already surf unbroken waves.' },
  ],
});
const where = (extra) => ({
  id: 'where', label: 'Where?', kind: 'one',
  options: [
    { label: 'Canggu', say: 'I\'d like to surf in Canggu.', we: 'We\'d like to surf in Canggu.' },
    { label: 'Uluwatu', say: 'I\'d like to surf in Uluwatu.', we: 'We\'d like to surf in Uluwatu.' },
    { label: 'Not sure', say: 'I\'m not sure where yet.', we: 'We\'re not sure where yet.' },
  ], ...extra,
});
const day = { id: 'date', label: 'Which day?', kind: 'date', say: 'I\'m thinking of {}.', hint: 'Leave it blank if you don\'t know yet.' };
const count = { id: 'count', label: 'How many of you?', kind: 'count', one: 'It\'s just me.', many: 'There are {} of us.' };

const guidingLevel = level('How do you surf?');
guidingLevel.options[0].hintBook = { text: 'Never surfed? Start with a lesson. You can book a coach online, in Canggu or Uluwatu.', button: 'See lesson times', service: 'lesson' };

export const TOPICS = {
  guiding: {
    label: 'Surf guiding', title: 'Ask about guiding',
    intro: 'Tell us how you surf and we\'ll say where we\'d go.',
    opens: 'I\'d like to ask about private surf guiding.',
    questions: [guidingLevel, where(), day, count],
    ends: 'What do you suggest, and what does it cost?',
  },
  group: {
    label: 'Group sessions', title: 'Ask about a group surf',
    intro: 'Tell us how many of you there are and how you surf.',
    opens: 'I\'d like to ask about a group surf session.',
    questions: [
      { ...count, required: true, need: 'Tell us how many. A guess is fine.', one: 'It\'s just me, so I\'d be joining others.' },
      { id: 'level', label: 'How do you surf?', kind: 'one', options: [
        { label: 'First timers', say: 'I\'ve never surfed before.', we: 'None of us have surfed before.' },
        { label: 'Can stand up', say: 'I can stand up on a board.', we: 'We can all stand up on a board.' },
        { label: 'Surf unbroken waves', say: 'I already surf unbroken waves.', we: 'We all surf unbroken waves.' },
        { label: 'A mix', say: 'I\'m somewhere in between.', we: 'We\'re a mix of levels.' },
      ] },
      day,
    ],
    ends: 'Can you do that, and what does it cost?',
  },
  trip: {
    label: 'Surf trips', title: 'Ask about the next trip',
    intro: 'Lombok and Sumbawa. Tell us how you surf and when you\'re free.',
    opens: 'I\'d like to hear about your surf trips to Lombok and Sumbawa.',
    questions: [
      level('How do you surf?'),
      { id: 'months', label: 'Which months are you free?', kind: 'months', say: 'I\'m free in {}.', hint: 'Tap as many as you like.' },
      count,
    ],
    ends: 'When is the next one, and what does it cost?',
  },
  photo: {
    label: 'Surf photos', title: 'Ask about surf photos',
    intro: 'Tell us where and when you\'ll be in the water.',
    opens: 'I\'d like to ask about surf photography.',
    questions: [
      where({ label: 'Where will you surf?', required: true, need: 'Pick one. Not sure is fine.' }), day,
      { ...count, label: 'How many surfers?', one: 'It\'s just me in the water.', many: 'There are {} of us in the water.' },
    ],
    ends: 'Are you free, and what does it cost?',
  },
  explore: {
    label: 'Explore Bali', title: 'Ask us where to go',
    intro: 'Tell us what you feel like and we\'ll say where we\'d go.',
    opens: 'I\'d like some ideas for getting around Bali.',
    questions: [
      { id: 'what', label: 'What do you feel like?', kind: 'text', required: true, need: 'A word or two is plenty.', hint: 'Brunch, a quiet beach, somewhere for sunset.', say: 'What I feel like: {}.' },
      { id: 'when', label: 'When?', kind: 'one', options: [
        { label: 'Today', say: 'I\'d like to go today.', we: 'We\'d like to go today.' },
        { label: 'Tomorrow', say: 'I\'d like to go tomorrow.', we: 'We\'d like to go tomorrow.' },
        { label: 'This week', say: 'I\'d like to go this week.', we: 'We\'d like to go this week.' },
        { label: 'Not sure yet', say: 'I haven\'t picked a day yet.', we: 'We haven\'t picked a day yet.' },
      ] },
      count,
    ],
    ends: 'Where would you send me?', endsWe: 'Where would you send us?',
  },
  stay: {
    label: 'Places to stay', title: 'Ask about a place to stay',
    intro: 'Tell us your dates and what you\'d like to spend.',
    opens: 'I\'m looking for somewhere to stay in Bali.',
    questions: [
      { id: 'dates', label: 'Your dates', kind: 'stay', required: true, need: 'Pick the day you arrive.', say: 'I arrive on {}.', sayBoth: 'I arrive on {} and leave on {to}.' },
      count,
      { id: 'budget', label: 'Budget for a night', kind: 'text', hint: 'Any currency. A range is fine.', say: 'My budget for a night is {}.' },
    ],
    ends: 'What would you suggest?',
  },
  community: {
    label: 'Community', title: 'Come and join in',
    intro: 'Pick what you\'d turn up for, or suggest something.',
    opens: 'I\'d like to join in at Tiki Tani.',
    needsOne: ['what', 'idea'], needsOneText: 'Pick one, or write your idea.',
    questions: [
      { id: 'what', label: 'What would you join?', kind: 'some', say: 'Count me in for {}.', options: [
        { label: 'Surf meetups', say: 'surf meetups' }, { label: 'Sunset gatherings', say: 'sunset gatherings' },
        { label: 'BBQ events', say: 'BBQ events' }, { label: 'Beach cleanups', say: 'beach cleanups' },
      ] },
      { id: 'idea', label: 'Got an idea of your own?', kind: 'long', say: 'I have an idea: {}.' },
    ],
    ends: 'What\'s coming up?',
  },
  partner: {
    label: 'Partners', title: 'List your place',
    intro: 'Tell us what you run and where to look at it.',
    opens: 'I\'d like to talk about listing my business with you.',
    questions: [
      { id: 'name', label: 'Business name', kind: 'text', required: true, need: 'We need the name to look you up.', say: 'It\'s called {}.' },
      { id: 'kind', label: 'What is it?', kind: 'text', hint: 'Cafe, villa, yoga studio, boat trips.', say: 'What it is: {}.' },
      { id: 'area', label: 'Where is it?', kind: 'text', hint: 'Berawa, Uluwatu, Ubud.', say: 'You\'ll find us in {}.' },
      { id: 'link', label: 'Instagram or website', kind: 'text', say: 'Have a look: {}', ownLine: true },
    ],
    ends: 'How does it work?',
  },
  hello: {
    label: 'Say hello', title: 'What\'s on your mind?',
    intro: 'Write it the way you\'d say it. We\'ll read it on WhatsApp.',
    opens: '', noteInto: 'message',
    questions: [{ id: 'message', label: 'Your message', kind: 'long', required: true, need: 'Write a line or two first.', say: '{}', ownLine: true }],
    ends: '',
  },
};
