// play/castwords.js: the people everybody in town knows, and every word they say. This is the file to change when a joke doesn't land: nothing else has to be touched.
// Where they live: gen/locals.js. When they come out and what they do: play/locals.js. What they look like: life/view/person.js CAST_LOOK.
//
//   CAST[id]   name, note: on the board, when it is their fence. mood: what kind of customer (play/moods.js). dog: who comes along on the lead. pace: feet a second. say: their lines
//   STORY      their stories, a beat at a time as the company grows (play/story.js)
//   OUTS       the hired crew when it builds a call without you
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
/** Inspector Ray (play/rayman.js). hello, waiting: he stands by the fence. see_: at a place on the line: a slide gate that rolls (roll) or binds (bind), the top of a tall fence, a gate that drags, a bad one, a fine one, something that was put right. fail, pass, pass_first, pass_posts (some posts stand crooked): what he makes of it. */
CAST.ray = {
  name: 'Inspector Ray', note: 'from the town. Has a clipboard, and a clipboard for the clipboard', mood: 'picky', pace: 7,
  say: {
    hello: ['Ray. From the town. Don\'t mind me. Everybody minds me', 'Take your time. I have eleven forms to fill in', 'I\'ll be here. With the clipboard. We come as a pair'], waiting: ['I\'m not in a hurry. The town pays by the hour', 'I measured my lunch while you worked. It passed', 'My wife says I can\'t turn it off. I gave her a 7 for that'],
    see_roll: ['Open. Shut. I could do this all day. I did, once', 'It rolls. Quietly. I don\'t trust quiet', 'Nothing under it. I looked. Twice'], see_bind: ['Hear that? That\'s a gate asking for help', 'It binds. A gate this size should roll with one finger'], see_tall: ['Twenty-four feet. I brought my long tape and my good neck', 'That\'s a lot of fence between a ball and a window'],
    see_gate: ['This gate drags. I heard it from the car', 'A gate should swing. This one is plowing'], see_bad: ['No. Not this one', 'Hm. I\'m writing that down', 'Somebody did this one with their eyes closed', 'This one goes on page two'], see_fine: ['Hm. Fine', 'I have nothing to write. I don\'t like that', 'Straight. Annoyingly straight'], see_again: ['Better', 'Now that I can sign', 'Was that so hard?'],
    fail: ['Red. Fix what I pointed at, then we talk', 'Not today. It\'s all on the form. In triplicate', 'I can\'t sign this. I tried. The pen refused'], pass: ['Green. Signed, stamped, dated. My favourite part', 'It passes. I\'m as surprised as you are'],
    pass_first: ['Green, first time. I\'ll have to sit down in the car', 'First time! I brought the red one for nothing'], pass_posts: ['Green. I saw the posts, though. I wrote them down', 'It passes. The posts and I will never be friends'],
  },
};
/** Their stories (play/story.js), told one beat at a time, in this order. When it may come: day, built (Projects done), top (the company's level: 1 Small crew, 2 Contractor, 3 Commercial, 4 Industrial), crew (people hired; nobody hired and the next one is due: this one is left out): at least that much, and two days after their last one.
 *  card: on the morning card, up to about 170 letters. say: what they tell you themselves the next time you meet, up to 90 letters. note: who they are from then on. _happy, _cross: when you built their fence and that is how they remember it. */
export const STORY = {
  bernie: [
    { day: 1, card: 'Bernie, your old boss, sold you his truck and went home to be retired. He is retired on the sidewalk, looking at your truck.', say: ['You bought the truck. The advice came with it. No, you can\'t give it back', 'Retired two days. I\'ve alphabetized the screws'] },
    { built: 2, card: 'Bernie has a new hobby. He counts your posts from across the road and writes it in a little book.', say: ['Not checking on you. I happen to own a notebook', 'You set eleven on that one. I\'d have set eleven. Hm'] },
    { built: 4, card: 'Bernie\'s own fence is the one he built in his first year. He says nobody touches it, and he looks at you when he says it.', card_happy: 'Bernie leans on his new fence every morning with a coffee. He tells people he trained whoever built it.', card_cross: 'Bernie sent you a list of what is wrong with his fence. It has a cover page.',
      say: ['Built it at nineteen. It leans now. So do I. We have an understanding'], say_happy: ['People ask who built mine. I say I did. Through you'], say_cross: ['Did you get the list? There\'s a second list'] },
    { crew: 1, card: 'Bernie heard you hired somebody. He came by the shop to ask one question: do they know which end of the shovel.', say: ['Your first hire! Mine quit at lunch. Came back at supper. Stayed thirty years', 'Pay them on Fridays. Feed them on Mondays. That\'s the whole trick'] },
    { top: 2, card: 'Bernie got a date for the new hip. He asked the doctor what footing they use.', say: ['New hip next week. I told them: go below the frost line'] },
    { top: 3, built: 12, note: 'your old boss, forty years of fences and one new hip', card: 'Bernie is home with the new hip. It works so well that he walked to three of your Projects before breakfast.', say: ['New hip! I can disagree with you at twice the speed now', 'It clicks when a post is out of plumb. Best thing I ever bought'] },
    { top: 4, built: 20, note: 'your old boss. Gave you his sign, and tells everybody', card: 'Bernie took his old company sign down from the garage. He wants it to hang in your shop. He brought his own nails, his own ladder and three levels.', say: ['The sign was only gathering dust. So was I', 'I counted your posts again. Then I stopped. I don\'t need to anymore'] },
  ],
  dot: [
    { day: 2, card: 'Dot at the supply counter runs a pool on how long your company lasts. She put her own five dollars on "longer than the pool".', say: ['The smart money is on you. It\'s my money. It\'s five dollars', 'No pressure, but nine people have you down for Thursday'] },
    { day: 4, card: 'Picketly opened an account at Dot\'s counter and wanted to pay with a picture of money. Dot asked for the other kind.', say: ['They asked for posts that come pre-leaned. I had some, actually', 'I put them at the back of the line. There was no line. I made one'] },
    { built: 5, card: 'The owner of the supply store wants to sell it and go fishing. It is a secret. Dot has only told the people who came in.', say: ['You didn\'t hear it from me: the store\'s for sale. You did hear it from me', 'Thirty years behind that counter. I know where everything is. Even the lost things'] },
    { top: 2, card: 'Picketly made an offer for the supply store. They would keep the building and sell one kind of fence from a screen. Dot has started counting her savings.', say: ['One kind of fence! From a screen! Who would they talk to? Me? No!', 'I have the savings, the coffee jar and a very good hat. Almost there'] },
    { top: 3, card: 'The bank asked Dot who would still buy at the counter. She put your order book on the table, and it made a noise.', card_cross: 'The bank asked Dot who would still buy at the counter. She put your order book on the table. She did not mention her own fence.', say: ['The bank man said your name twice. The second time he smiled', 'Buy a box of ties today. Any box. The bank man is watching'] },
    { top: 4, note: 'owns the supply store now, and still knows everything first', card: 'There is a new sign over the supply store. It says DOT\'S. The coffee is the same. She has apologized for the coffee.', say: ['My store! Same counter, but now I lean on it differently', 'I gave myself a raise. Then I asked myself what I was thinking'] },
  ],
  agnes: [
    { day: 3, card: 'Agnes\'s beagle Biscuit got out again. He was home by supper, with somebody\'s slipper. Agnes is asking around for the other foot.', say: ['Is this your slipper, dear? No? He has excellent taste, usually', 'He only goes out to say hello. He says it to everybody\'s sandwiches'] },
    { built: 3, card: 'Agnes keeps a map of everywhere Biscuit has dug his way into. It is a very good map. The town asked for a copy.', say: ['Eleven yards, dear, and the bank. He was very polite in the bank', 'He goes under. Never over. Over is for cats, he feels'] },
    { built: 6, card: 'Agnes is saving for a proper fence in a cookie tin. Biscuit has found the tin. The money is fine. It was a cookie tin with cookies on top.', card_happy: 'Biscuit has not been out since you built that fence. Agnes says he sits in front of it and thinks.', card_cross: 'Biscuit was out from under his new fence before the kettle boiled. He waited at the gate to be let back in.',
      say: ['Nearly there with the tin, dear. If he would only stop guarding it'], say_happy: ['He brings me his plans, dear. This one had a ladder in it', 'Best sleep in years. For me. He\'s up all night, thinking'], say_cross: ['He took the neighbours a stick, to say sorry. They live four doors down'] },
    { top: 2, card: 'Agnes wants a dog park for the town, with a real fence around it. She baked for the whole town hall. They are thinking about it. They think better with tarts.', say: ['The mayor had four, dear. He can\'t say no with his mouth full', 'Somewhere they can all dig, dear. Biscuit would give lessons'] },
    { top: 3, card: 'The town said yes to the dog park. It passed by one vote and two dozen butter tarts.', say: ['We won, dear! Biscuit voted. Nobody stopped him', 'I said there is only one company I\'d let near that fence. I meant you, dear'] },
    { top: 4, note: 'eighty-four, bakes. Biscuit has his own park now, and a key to it', card: 'The dog park is open. Biscuit was to cut the ribbon. He has the ribbon now, and nobody can catch him.', say: ['He goes in by the gate now, dear. Then he digs out, to see if it still works', 'They named the big hole after him. He cried, or it was the wind'] },
  ],
  picketly: [
    { day: 5, card: 'Picketly asked the town for a review. The town wrote one. It was about the van.', say: ['We got two stars! One was for the van', 'The van\'s the best part. Everybody says so. Everybody'] },
    { built: 7, card: 'Somebody from Picketly was seen across from your last fence, holding up a thumb to a corner post. They wrote something down.', say: ['How come yours don\'t wobble? Asking for the app', 'You go how deep? No. Four feet? With what?'] },
    { top: 2, built: 10, card: 'Picketly bought a level. They are looking for the place where you charge it.', say: ['It has a bubble in it. We sent it back. They sent another one with a bubble', 'The senior one is me now. The other senior one went to dental school'] },
    { top: 4, card: 'One of Picketly\'s fences stood up straight all week. People drove over to see it. The two who built it were there, with a string line, very proud.', say: ['We turned the app off. We just looked at it. It was straight!', 'We put concrete in one. Don\'t tell the app'] },
  ],
  ray: [
    { top: 2, card: 'Pools and parks need a signature from the town. The signature is called Ray. He irons his clipboard.', say: ['You\'re the new one. I have a page for you. It\'s empty. I like it empty'] },
    { top: 3, card: 'Ray gave your company its own tab in his binder. Dot says only two others ever had one, and one of those was a bridge.', say: ['You have a tab now. Blue. I don\'t hand out blue'] },
    { top: 4, card: 'Ray was seen smiling at one of your gates. Three people saw it. He has asked for their names.', say: ['It was the sun. I was squinting. Put that away', 'It latched. By itself. I went back at night to see it again'] },
  ],
};
/** The foreman of a works yard, the customer there (play/folks.js). */
CAST.foreman = {
  name: 'The foreman', note: 'runs the works yard, and three radios', mood: 'rush', pace: 5,
  say: {
    hello: ['You the fence? Good. Walk with me, I\'ve got a truck at nine', 'Finally. Things walk out of this yard. Pallets don\'t have legs. Come on'],
    way: ['Along here. Mind the drums. I don\'t know what\'s in them either', 'Straight down here. Straight like a fence, not straight like my crew says it', 'Right on this line. Nobody parks on it. I told them. They parked on it'],
    gate: ['Gate here. A truck has to fit. A truck and a driver who thinks he fits', 'And this is the gate. It gets opened forty times a day and closed twice'],
    end: ['That\'s the lot. Questions? Good. I\'ve got a phone ringing somewhere', 'That\'s it. Eight feet, barbed wire, and a gate that shuts. I ask for so little'], alone: ['Walk it yourself, then. I\'ve got a forklift to find'],
    good: ['Now that keeps pallets in', 'Straight. I\'d hire you, but then who\'d build the fence', 'Look at that. I\'m going to make them all look at that'], fair: ['It\'ll hold. Tidy up the next one', 'All right. I\'ve signed for worse. This morning, in fact'], poor: ['My forklift driver parks straighter than that. He doesn\'t park straight', 'Is that the plan or is that the accident?'],
    nice: ['Somebody film that', 'That\'s how it\'s done! Did you all see how it\'s done?'], ouch: ['I didn\'t see that. The insurance form has too many pages', 'And that\'s why we wear the hats'], bare: ['Holes I can make myself. Call me when there\'s steel in the air'],
    tip: ['Done and I didn\'t have to phone you once. Here', 'For the crew. Coffee. The real kind, not ours'], none: ['It shuts. That\'s what I paid for'],
  },
};
/** The people at work in a works yard (play/yardhands.js), to whoever walks up. */
export const YARDS = {
  count: ['Forty-one. Forty-two. Hello. One. Two', 'The list says eleven. The shelf says nine. The shelf always wins', 'I count it every day. It\'s never the same yard', 'If you see a yellow drum, don\'t. Just tell me where'],
  carry: ['This goes there. Yesterday it went back', 'Heavy? No. Awkward? Also my middle name', 'It says this side up. It doesn\'t say which this', 'Ask me what\'s in it. No, really, do you know?'],
  sweep: ['Dust comes in by the gate. So, thank you', 'I had this clean once. A Tuesday', 'Will it keep the leaves out? Ask him if it keeps the leaves out', 'Mind the pile. That\'s the morning\'s work'],
};
/** The hired crew on a call of its own (play/outmen.js), when you come by. work: while they are at it. fix: back to put something right. done: on their way to the truck. */
export const OUTS = {
  work: ['We\'ve got this one, boss', 'You\'re not supposed to see it yet', 'It\'s going great. Don\'t look at that end', 'We\'d be faster if nobody watched', 'Did you bring lunch? No? Just checking', 'The customer likes me better', 'We found your other level'],
  fix: ['It was like that when I found it. I found it yesterday', 'Two minutes. It\'s always two minutes', 'Nothing to see here, boss'], done: ['That\'s the last of it. Race you to the shop', 'Done! Mostly on purpose', 'I call the front seat'],
};
/** Everybody else. home: they stand outside their own house. */
export const ANY = {
  street: ['Morning!'], street_happy: ['There goes the fence builder! Best on the street', 'Fence is still standing! So am I!', 'My neighbour wants one now!', 'Hey! Looks great! Still!', 'I tell everybody it was you!'],
  street_cross: ['Hmph', 'Oh. You', 'It leans more every day', 'I hope the next one goes better for them', 'We don\'t talk about the fence'],
};
