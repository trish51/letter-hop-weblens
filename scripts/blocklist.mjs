// blocklist.mjs — words kept out of Letter Hop.
//
// HARD: removed from every list, so typing them is "not a word". Sexual and anatomical terms,
//       slurs, strong profanity. Plus everything 4 letters long in LDNOOBW (naughty-words, en.json).
// SOFT: still accepted as a step (they are real words a player may try), but never used as a
//       start word, end word or hint, so the game itself never shows them.
export const HARD = `
anal anus arse arsy boob bung clit cock coon cums cunt dick dild dong dyke fags fuck gook
homo hoer hoes jism jizz kike knob kyke lube milf muff nads nazi nude orgy paki pimp poon
porn pron pube puss quim rape sexy shag shat shit slag slut smut spaz spic spik tard tits
titi tity twat wang wank whor wogs wops yids dago gimp cuck mong frig sext boff bonk poof
scat teat wazz turd piss
`.trim().split(/\s+/);

export const SOFT = `
butt damn hell fart poop crap suck hump lust kink weed dope coke meth drug kill dead dies
gore guns bomb stab bong toke beer wine brew gins ales rums ugly hate cuss dang darn tush
bust bras dumb dork liar lies sick sins vomit puke barf burp snot pubs drunk shot gash
gays lesb bare nape oral strip sexs sexy womb ovum hips thug cult gang raid riot slay
kill dead tomb doom pyre noose nude porky hick slob dope boozy booze wino perv leer ogle
bitch spew pukes
`.trim().split(/\s+/);

// NOT_ANSWER: fine as steps, but dull or odd as a start/end word (function words, archaic or
// technical words, mild insults).
export const NOT_ANSWER = `
also away been both came come does done each else even ever from have here into just kept
like many more most much must once only onto over said same some such than that thee them
then they thou unto upon very were what when whom will with your lest lain lied died owed
sued swum rout wont baud buss cant duff ergo scum vile jerk evil lisp wive sine rend null
deem dole pope ally info data byte cite emit mere tome dire norm unit text menu node user
item area busy duly idle vend wade sect gone told whim
`.trim().split(/\s+/);
