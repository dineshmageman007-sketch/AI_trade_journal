# Sync (no server, no cost)
Your data is copied to a **private** GitHub repository (`journal.json` + `charts/` images). Each device keeps its own full local copy and works offline; it syncs when online.

## One-time setup (do once, then same on both devices)
1. github.com -> New repository, name e.g. `journal-data`, **Private**, tick "Add a README".
2. GitHub -> Settings -> Developer settings -> Fine-grained tokens -> Generate new token. Repository access: *Only select repositories* -> `journal-data`. Permissions -> **Contents: Read and write**. Copy the token.
3. In the app: **More -> Sync devices**, paste `yourname/journal-data` and the token, **Save & sync now**.
4. Repeat step 3 on the other device (same repo, same token).

## How it behaves
- When you open the app it FIRST fetches the cloud copy (a short "Getting your latest data" screen), then you work normally.
- Every change is saved to the cloud automatically ~2 s later, and again when you leave the app. No questions asked.
- Meant for one device at a time. If both devices somehow changed, the NEWER change wins automatically and the other copy is kept: More -> Sync devices -> **Save replaced copy** gives it back as a file.
- Tab switching / filters are not "changes", so they never trigger a sync.
- Chart images sync silently as files in `charts/`, like the rest of the data. A trade without a chart (or with an image that is nowhere) never shows an error.
- The token stays on the device (never inside the journal or the repository). The app refuses a public repository.
- The PC app also keeps 14 daily local backups next to its data file.

## Sharing with friends (profiles)
- Give a friend the same repository name + token. In their app: More -> Sync devices -> connect, then **create their own profile** (e.g. "Hari"). Each person's journal is stored separately in the repo (`p/<name>/journal.json`), so nobody overwrites anybody.
- More -> **Profiles** (or the name chip above the page title) lists everyone. Tap a name to look at their journal (read-only, including chart images). **Back to my journal** returns to yours.
- Switching phones/PCs: connect, then tap **This is me** next to your own name.
- First update from the single-journal version: the app asks you once to type your name and **Move my original journal to this name**. Update every device (PC and phone) before using profiles; an old app version keeps writing the old file.
- Anyone holding the token can technically change any file in the repo, so only share it with people you trust.
