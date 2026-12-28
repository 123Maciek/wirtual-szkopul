# Wirtual Szkopuł (Virtual Contests)

A Manifest V3 browser extension that brings five-hour virtual informatics olympiad contests to [Szkopuł](https://szkopul.edu.pl/), with a countdown, spoiler protection, and a dedicated results view.

**Version:** 1.0.11 · **License:** MIT · [Polska dokumentacja](README.pl.md)

## Why it exists

Past olympiad rounds are excellent training material, but practicing directly on an online judge makes it easy to accidentally see scores or standings. Wirtual Szkopuł provides a local, time-limited simulation using the existing judge and task archive.

## Features

- Start one five-hour virtual contest per round in the browser profile. Only one virtual contest can be active at a time.
- Persistent countdown with progress indicator and warnings during the final hour and final 15 minutes. Time continues even when the browser is closed.
- During the virtual, the contest's task list and submission form are restricted to the selected round.
- Standings and unrelated contest tabs are hidden or redirected; other contests remain accessible.
- Final testing reports and final scores are masked during the virtual. Preliminary reports and the user's own source-code view remain available.
- After the round, a dedicated results view shows the sum of best task scores, submission counts, and elapsed time to best scores. It considers ordinary submissions made during the virtual's time window.
- Local history prevents restarting the same round in the same profile.
- Compatible with the separate Szkopuł Olympiad Mode extension.

## Important: automatic resubmission

Once the virtual finishes and judging settles, this version automatically resubmits the best ordinary solution for each attempted task on Szkopuł (earliest submission on a tie).

**Each accepted resubmission consumes a submission attempt.** Use the extension only on rounds where resubmission is permitted and still possible. It may open a background Szkopuł tab to complete the process. The browser and extension must be running and the user must be signed in to the original account. If a submission cannot be confirmed, check the judge's history rather than assuming it failed.

This behavior is part of version 1.0.11. The result view displays its progress. It applies to newly started virtuals and virtuals active at the time of the relevant update, not older finished history entries.

## Installation

No build step, backend, or external dependencies are required.

1. Download this repository as a ZIP and extract it, or clone the repository.
2. Open `chrome://extensions` in Chrome (version 120 or later), or `opera://extensions` in Opera/Opera GX.
3. Enable **Developer mode**.
4. Choose **Load unpacked** and select the directory containing `manifest.json`.
5. Refresh any open Szkopuł tabs.
6. Open a contest's Tasks page, select a round using **Zacznij wirtuala** (Start virtual), and confirm.

The timer appears below the navigation menu or in the lower-left corner when the menu is hidden. You can also view it in the extension popup, including while reading a PDF statement. Use **Zakończ** (Finish) to end a virtual early, and **Zobacz wynik** (View result) to revisit a completed round.

For updates, replace the files in the same folder and reload the extension on the browser extensions page. This preserves locally recorded rounds in the same installed extension.

## Privacy and permissions

The supplied source is scoped to `https://szkopul.edu.pl/*` and uses the user's current Szkopuł session. No external backend, analytics, or API key is required.

| Permission | Purpose |
| --- | --- |
| `storage` | Store local virtual-contest records, account association, results and resubmission progress |
| `alarms` | Track deadlines and schedule background work |
| `declarativeNetRequestWithHostAccess` | Limit navigation within the active contest, including native PDF and other document views |
| Szkopuł host access | Read contest pages, submission history and the user's own best source submissions for automatic resubmission |

Source code downloaded for resubmission is not persisted by the extension. The extension sends it back to Szkopuł for resubmission. Removing the extension or clearing its storage can erase local history. No browser profile data or account information is included in this repository.

## Limitations

This extension provides a voluntary client-side practice environment. It is not a secure contest enforcement system: original server responses can still be inspected using developer tools. It cannot change the judge's deadlines or submission limits. Szkopuł must accept submissions for the selected tasks, and changes to the platform's HTML may require an update.

## Contributing

Issues and pull requests are welcome. Include the browser and extension versions, expected behavior, and steps to reproduce the issue. Do not share account credentials, session tokens or private submissions in public issues.

This is an independent community project; it is not affiliated with the Szkopuł platform or its organizers.

Released under the [MIT License](LICENSE).
