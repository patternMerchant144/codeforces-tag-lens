# CF Tag Lens

A Chrome extension that turns any Codeforces profile into a practice list. It adds a panel showing every problem that person has solved, which you can filter by topic.

- **Filter by tag.** Pick one or more, such as `dp` + `trees`. Problems must have all of them.
- **Set a rating range**, and sort by newest, easiest or hardest.
- **Hide problems you have already solved**, so only new ones are left.
- **Read their code.** Each problem links to that person's first accepted submission.

## Install

1. [Download the ZIP](https://github.com/patternMerchant144/codeforces-tag-lens/archive/refs/heads/main.zip) and extract it, or clone this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder that contains `manifest.json`.
4. Open any profile, such as <https://codeforces.com/profile/tourist>, and click **Show solved problems**.

Keep the folder where it is, because Chrome loads the extension from there.

## Privacy

The extension only runs on Codeforces profile pages and only talks to Codeforces. It has no server, analytics or API key. Results are cached in your browser for 15 minutes, along with the handle you compare against.

## Good to know

- Codeforces allows one API call per two seconds, so hiding your own solves can take a moment the first time.
- Tags describe the problem, not how the person solved it. Some gym and new problems have no tags or rating.
- Codeforces restricts who can view some submissions, especially in gyms, so a few **View code** links may not open.
- Div. 1 / Div. 2 copies are merged when they have the same name and rating and consecutive contest IDs. About 3% of paired rounds have non-consecutive IDs, so a few copies can still appear twice.

## Contributing

Issues and pull requests are welcome. There is no build step and there are no dependencies.

- `core.js`: parsing, merging and filtering, with no DOM or network code. Tested by `core.test.js`.
- `content.js`: API calls, caching and the panel.
- `panel.css`: styles, scoped to the panel.

Run the tests with `node --test`. To try a change, click the reload icon on the extension's card in `chrome://extensions`, then reload the profile page.

## License

[MIT](LICENSE). This is an unofficial project and is not affiliated with Codeforces.
