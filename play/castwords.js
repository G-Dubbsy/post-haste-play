// play/castwords.js: the people everybody in town knows, and every word they say. This is the file to change when a joke doesn't land: nothing else has to be touched.
// Where they live: gen/locals.js. When they come out and what they do: play/locals.js. What they look like: life/view/person.js CAST_LOOK.
//
//   CAST[id]   name, note: on the board, when it is their fence. mood: what kind of customer (play/moods.js). dog: who comes along on the lead. pace: feet a second. say: their lines
//   ANY        what anybody whose fence you built says when you come by again
// One of the lines is picked. A key with _happy or _cross behind it is used when they remember you that way (4 or 5 stars, 1 or 2 stars), otherwise the plain one:
//   as a customer   hello, way, gate, end, alone, good, fair, poor, nice, ouch, bare, tip, none     (the same as SAY in play/folks.js; what is left out here, they say as anybody would)
//   as a neighbour on your fence line   chat, sorry, bored
//   on the street   street: they meet you.   look_good, look_fair, look_poor, look_bare: they stop and look at the fence you are building
// Keep a line under about 90 letters. "Project", never the other word. Nobody is ever hurt, the dog included.
export const CAST = {
  bernie: {
    name: 'Bernie', note: 'built fences for forty years, then the hip went. Your old boss', mood: 'picky', pace: 3.3,
    say: {
      hello: ['You\'re late. You\'re not, but you would have been. Come on, I\'ll show you the line'], hello_happy: ['There\'s the one who listens. Come, it goes here. Try not to show off'], hello_cross: ['I had other names. They were busy. Corners first this time'],
      way: ['Corners first. Everything hangs off the corners', 'The string line never lies. You do', 'Mind the hip. I mean mine'], gate: ['Gate goes here. It swings, it latches, nobody writes a poem about it'], end: ['That\'s it. I\'ll be at the kitchen window. I won\'t say a thing. I will'], alone: ['Fine. I walked it alone for forty years'],
      good: ['Plumb. I checked. Then I checked my level', 'That\'s a corner post. I taught somebody something'], fair: ['It\'ll stand. Mine stood better', 'Line posts wander a hair. Just a hair. I\'m old, not blind'], poor: ['Who taught you that? Don\'t answer', 'I\'ve seen straighter bananas'],
      nice: ['Ha! Do that again', 'Now you\'re showing off'], ouch: ['I\'ll pretend I was looking at a bird', 'Leave it a second. Now fix it'], bare: ['That\'s a hole. Call me when there\'s a post in it'], tip: ['Don\'t thank me. It\'s for coffee. Good coffee'], none: ['It\'s up. So is the grass'],
      chat: ['A fence is a promise you can lean on. I had that on my truck', 'Never let the customer see you guess', 'I dug this street by hand. Uphill. The street was uphill then', 'You dig deeper than I did. Don\'t tell anybody', 'I miss the auger. The hip doesn\'t'], sorry: ['I know where I\'m standing. All right, all right'], bored: ['Kettle\'s on. Rule six: wet concrete waits for no one'],
      street: ['Morning, boss. That used to be me', 'Still pulls left, that truck? No? Give it time'], street_happy: ['I leaned on my fence today. It leaned back. Good work', 'I showed my fence to the doctor. He asked about the hip'], street_cross: ['I walked past my fence. I walked faster', 'My fence and I are not speaking'],
      look_good: ['Who set that corner? You? Hm. Good', 'I\'d have put my name on that one'], look_fair: ['Not bad. Not mine, but not bad'], look_poor: ['I\'ll come back when it\'s straight', 'Is it meant to follow the wind?'], look_bare: ['Nothing up yet? I\'d have had two sides done'],
    },
  },
  dot: {
    name: 'Dot', note: 'runs the counter at the supply store and knows everything first', mood: 'chatty', pace: 4.3,
    say: {
      hello: ['There you are. I knew you were coming before you did. Walk with me, I have news'], hello_happy: ['My favourite customer is my fence builder. Come on, I\'ll show you where it goes'], hello_cross: ['Oh, it\'s you. No, no. Everybody deserves a second chance. I told everybody that'],
      way: ['You didn\'t hear this from me', 'She bought twelve bags of concrete for one post. One!', 'Along here. Anyway, so then he says'], gate: ['Gate here. Wide enough for the good gossip'], end: ['That\'s the line, and that\'s all I know. Today'], alone: ['Suit yourself. You\'ll never know who bought the pink paint'],
      good: ['Oh, that is getting talked about. By me', 'I sold you those posts and I still didn\'t know they could look that good'], fair: ['Nice. I\'ll round it up when I tell people'], poor: ['I won\'t say a word. I\'ll say several', 'Was that on sale?'],
      nice: ['I\'m telling everybody about that one'], ouch: ['I saw nothing. By noon the whole town saw nothing'], bare: ['Nothing up yet. That\'s not even a story'], tip: ['Here. And ten coffees gets you a little off. Forever. Don\'t tell the owner'], none: ['Well. It gives people something to talk about'],
      chat: ['Picketly bought all my cheap posts. I sold them the good receipts', 'Somebody asked me what a tension band is. I said they broke up', 'Bernie never trusted fast-setting concrete. Or cordless drills. Or Tuesdays', 'Guess who bought a gate and no fence. Go on, guess', 'Coffee\'s free at the counter. It tastes like it'], sorry: ['Me? In the way? I\'m the news. Moving, moving'], bored: ['Must go. I\'ve told you everything and I have three more streets'],
      street: ['Morning! I already know where you\'re going', 'Heard about your day. It hasn\'t happened yet'], street_happy: ['Everybody asks about my fence. The ones who don\'t, I tell', 'I told the whole counter about you. It was all good! Mostly good!'], street_cross: ['I\'m not talking to you. I\'m talking about you', 'I told people about my fence. You may want to use the back door'],
      look_good: ['Ooh. That\'s going to be all over town by lunch', 'Straight as my till at closing time'], look_fair: ['I\'ll tell them it\'s coming along'], look_poor: ['Oh dear. Oh, people are going to love this', 'Do you want me to say you were ill?'], look_bare: ['Just looking. For everybody'],
    },
  },
  agnes: {
    name: 'Agnes', note: 'eighty-four, bakes. Her beagle Biscuit digs under everything', mood: 'easy', dog: 'beagle', pace: 3.4,
    say: {
      hello: ['Hello, dear! Mind Biscuit, he is supervising. It goes just along here'], hello_happy: ['Oh, it\'s you again! Biscuit has been at the window since six. Come along'], hello_cross: ['Hello, dear. We\'ll try again, shall we? Biscuit forgives everybody. I\'m working on it'],
      way: ['Biscuit dug here. And here. That was a good one', 'He can\'t jump. He thinks he can', 'Lovely soil, he says'], gate: ['A gate that closes, please. He reads gates'], end: ['That\'s all of it, dear. There are squares on the porch. Biscuit had yours'], alone: ['Off you go, dear. I\'ll tell Biscuit the rest'],
      good: ['Oh, that is lovely. Biscuit is very worried', 'It looks like a birthday cake. A straight one'], fair: ['Very nice, dear. Did you eat today?'], poor: ['Well, it has character, dear', 'Is it tired? It looks tired'],
      nice: ['Ooh! Did you see that, Biscuit?'], ouch: ['Never mind, dear. My first pie went the same way'], bare: ['Biscuit wants to know whose hole that is'], tip: ['Here, dear. And a butter tart. With raisins, because I\'m not a monster'], none: ['Thank you, dear. Biscuit found the way out already'],
      chat: ['Biscuit got out again. He came home in a laundry basket', 'The bridge club has gates. They all have opinions', 'Would you like a lemon square? Biscuit licked only the one', 'Bernie and I were at school together, a hundred years ago', 'He doesn\'t bite, dear. Only shoelaces'], sorry: ['Oh, I\'m on your line! Come, Biscuit. Biscuit. Biscuit!'], bored: ['We must go, dear. There is something in the oven. I think'],
      street: ['Hello, dear! Say hello, Biscuit. He said it', 'You look thin. Do you look thin on purpose?'], street_happy: ['Three weeks and he hasn\'t got under it once! He is furious', 'I told the bridge club you used concrete. They clapped'], street_cross: ['Biscuit got under your fence in four minutes, dear. He was asleep for two', 'Come along, Biscuit. We don\'t point at fences'],
      look_good: ['Look, Biscuit. You wouldn\'t stand a chance', 'Oh, how straight! I must sit down'], look_fair: ['Coming along, dear! Biscuit has some notes'], look_poor: ['Biscuit is smiling. That\'s not good, dear'], look_bare: ['He\'s only looking, dear. He respects a good hole'],
    },
  },
};
/** Picketly, the other company (play/rivaltown.js): what its two people say when you come by while they are at it. */
CAST.picketly = {
  name: 'Picketly', note: 'the other company', mood: 'easy', pace: 3.6,
  say: {
    street: ['The app says it\'s straight', 'Straight is an extra. It\'s in the menu', 'We don\'t dig deep. We dig fast', 'What\'s a level? Is that the premium plan?', 'Our string line is on back order', 'Four stars! It was meant to be out of a hundred', 'It leans so the wind has less to do', 'You use concrete? Like, every time?', 'I started today. I\'m the senior one', 'They asked for chain link. The app only has this one', 'The app says we were done an hour ago', 'If it falls over, there\'s a button for that', 'Nice truck. Ours has a charger for phones'],
  },
};
/** Everybody else. home: they stand outside their own house. */
export const ANY = {
  street: ['Morning!'], street_happy: ['There goes the fence builder! Best on the street', 'Fence is still standing! So am I!', 'My neighbour wants one now!', 'Hey! Looks great! Still!', 'I tell everybody it was you!'],
  street_cross: ['Hmph', 'Oh. You', 'It leans more every day', 'I hope the next one goes better for them', 'We don\'t talk about the fence'],
};
