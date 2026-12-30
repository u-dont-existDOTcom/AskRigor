## Video and YouTube

<a id="hold-youtube-comment-findings"></a>

**Nothing drawn from YouTube comments goes on a public page until YouTube agrees: such findings are held privately, and the source is never hidden to get around the rule.**\
Why: AskRigor told YouTube such counts would appear only in people's own research answers, and its larger YouTube quota covers only the use it described.\
Not done: publishing comment findings without naming YouTube (218a); YouTube links on Atlas pages. · Decided: 22 to 25 Oct 2026 (owner answers 159, 170, 173); 31 Oct (208b); 2 Nov (218a, 219b, 227).

<a id="private-comment-summaries"></a>

**What comments show is kept privately meanwhile: AskRigor's summaries and the owner's comment maps are kept for review, reused in no one else's answers, and deleted if YouTube asks; a check refuses any push that would publish a map's numbers.**\
Why: the owner, 31 Oct: YouTube's rules "don't prevent me from having my own information, they just don't permit us to make public stuff without approval", and this repository is public.\
Not done: deleting summaries on day 30 (replaced 25 Oct, 175a); rewriting older public records that mention YouTube's own comment totals (212b). · Decided: 25 Oct 2026 (175a); 31 Oct (208b); 1 Nov (212b); 3 Nov (228a).

<a id="official-youtube-search"></a>

**YouTube searches stay on YouTube's official API, within its limits: videos found by the Gemini scout or web search are read by their ID, and a spent search quota becomes a stated limit, never a stop.**\
Why: YouTube's rules forbid scraping and getting around the quota, and AskRigor's YouTube quota covers only the use it described to YouTube.\
Not done: yt-dlp or other website readers, Bright Data, extra keys or projects for more quota, or calls made only to raise usage. · Decided: 29 to 30 Oct 2026 (owner answer 206a); scout first since 27 Sep.

<a id="gemini-youtube-scout"></a>

**In the Gemini app, Gemini finds YouTube videos with its own YouTube connector, using Spark's method, and AskRigor checks what it found; any caller can hand AskRigor its whole candidate list in one search_youtube call.**\
Why: the owner's test of 2 Dec 2026: Gemini's own connector found 48 real videos in three questions, 19 of them people's own stories, against AskRigor's Spark scout's 22 (2 own stories) and his laptop Gemini's 14 (7), every ID real. Gemini's results from AskRigor (search_youtube and survey results, on Gemini only) say to search with its own YouTube tool as Spark does and pass the IDs on; AskRigor's own search stays for when it has none (Gemini's temporary chats turn its connector off). The candidate list (later input candidate_list, caller-candidate-list.ts) takes Spark's packet form, objects or Spark's rows: every ID is checked against YouTube with the scout's identity check, finds without a usable ID are looked up by exact title (at most four searches a call), and the receipt marks the searches as the caller's own, not run or checked by AskRigor. Only what AskRigor uses is required, so a list with fewer searches or videos than Spark asks for is still checked. The check signs its own receipt kind, youtube_candidate_check (Codex's review of 2 Dec 2026, after the first build signed an ordinary search receipt): the final check counts its confirmed videos as found, but it is no discovery round, since AskRigor never saw its searches, so it earns no angle, saturation, open-discovery or treatment-coverage credit; a title lead with a declared channel matches only on that channel.\
Not done: running the caller's declared searches again to verify them; counting the caller's searches as AskRigor's discovery rounds; keeping the caller's notes on a video (they are leads, never evidence); more than four title searches a call. Gemini's catalog has no later inputs, so giving Gemini the list means publishing the input in its catalog: one refresh of AskRigor in Gemini, in its own commit; the owner chose to ship it (459 2a). Gemini's catalog was at its byte floor, so the input publishes only the fields AskRigor needs, and product names' length hint (1 to 500 characters) moved to the runtime check to make room. · Decided: 2 Dec 2026 (owner answers 456 1a, 459 2a); not yet released.

<a id="spark-treatment-categories"></a>

**Spark files each video under one of 13 treatment kinds, each defined in its instructions, with a rule for choosing and six tie-breaks; exercise, medicines, habits and surroundings each have a kind of their own.**\
Why: on 2 Dec 2026, 12 of 14 squats videos went under "local mechanical" because exercise had no kind, medicines had none, and sleep or stress shared one kind with mould or chemicals at home. The owner approved the exact words after two red teams (his own session's and Codex's): the kind of the treatment the video is about, whatever it reports of it (benefit, no change, harm or stopping); a program of equally central parts of different kinds goes under `other` with its parts named. The kinds are `medication`, `regenerative_or_biologic`, `conventional_injection`, `conventional_surgery`, `exercise_or_training`, `behavioral_or_psychological`, `exposure_control`, `nutrition_or_elimination`, `oral_supplement`, `local_mechanical` (narrowed to hands-on treatment and passive support), `topical_or_traditional`, `device_or_energy` and `other`. A kind outside these 13 in Spark's new output, the retired one included, goes to the scout's structural repair as any wrong value does, and a repair that keeps it fails; the repair gets no kind rules, which led it to rewrite fields it had to keep (Codex's reviews, 2 Dec 2026).\
Not done: a `combined_program` kind (it would look like coverage of a treatment family it isn't, and become the easy pick when a title says only "physio helped"); refiling older records (`behavioral_environmental` is still read unchanged, since a kind is part of a video's class ID and fingerprint; old `local_mechanical` rows stay); using the video's own method words instead of the kind's name in the private research mode's study search (a follow-up). · Decided: 2 Dec 2026 (owner answer 459 1a); not yet released.

<a id="gemini-video-reading"></a>

**Videos themselves are read through Google's Gemini API, which watches the public video; when a video couldn't be read, the answer says its account comes only from the title and description.**\
Why: YouTube's unofficial transcript route isn't allowed under OpenAI's plugin rules, and an answer must never describe a video it couldn't read as if it had (the owner's report #359).\
Not done: YouTube's unofficial transcript interface. · Decided: 2 to 3 Oct 2026 (owner answer 23A); released 4 Oct; 22 Oct (#359).


<a id="numbered-comment-authors"></a>

**The two direct YouTube comment tools replace author display names and channel IDs with numbers before storing or returning a result.**\
Why: the reader can still group comments by the same channel without retaining those author fields. Numbers are assigned in order of first appearance in one retrieval; an unknown channel gets a separate comment number. A fresh provider retrieval starts again, so numbers cannot be used to count unique channels across batches. Comment text and comment IDs remain and can identify authors.\
Not done: a name lookup table, cross-retrieval linkage, a publisher identity flag, or rewriting the separate audit's content hashes or full legacy Action output. The direct comment search does not gain a replay store. The published MCP tool lists stay unchanged; the two direct Action response schemas describe the numbers. · Decided: 28 December 2026; draft, not released.

Decided 30 December 2026 (owner answer 606a): the Privacy page covers the numbered ten-minute in-memory replay copy; no renewed acceptance. Third-release condition: a real app reads a long comment thread to its end. The separate audit continuation is unchanged.
