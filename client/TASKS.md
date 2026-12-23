# Frontend tasks

A to-do list for the React client, written by the backend pair on 2026-11-16. The API is finished, so everything below can be built against the real server today. Tick a box when a task is merged.

The tasks are in a suggested order: each one builds on the ones above it. Tasks 1 to 4 are the foundation and are best done first, by one person or together. After that, tasks 5 to 9 are independent of each other and can be split between you.

Every route, field name, and error code is documented in [server/README.md](../server/README.md). If the API does not do something a screen needs, tell the backend pair and we will change the API to fit.

## Before you start: run the API on your machine

You need MongoDB installed locally (or a free MongoDB Atlas cluster).

```sh
cd server
npm install
cp .env.example .env    # then set JWT_SECRET (the file explains how)
npm run seed            # adds ten sample games to the catalog
npm run dev             # http://localhost:3000
```

Check it works by opening <http://localhost:3000/api/games> in a browser. You should see the ten games as JSON.

## Foundation

<!-- ### 1. Fix the Login stylesheet import

- [DB] The first line of `src/pages/Login/Login.jsx` is `"import ./Login.css";`. The quotes are in the wrong place, so it is a plain string and the stylesheet never loads. Change it to `import "./Login.css";`. -->

### 2. Add an API helper

<!-- - [DB] Create `src/utils/api.js` with one function that every component uses to call the server, so the base URL and token handling live in one place. -->

<!-- - [DB] Read the base URL from `import.meta.env.VITE_API_URL`, falling back to `http://localhost:3000`. This lets the deployed site point at the deployed API later. -->

<!-- - [DB] Send `Content-Type: application/json` when there is a body, and `Authorization: Bearer <token>` when the user is signed in. -->

<!-- - [DB] When the response is not OK, throw an error carrying the API's `error.code` and `error.message`. Every API error has the shape `{ "error": { "code": "...", "message": "..." } }`. A `204` response has no body, so do not try to parse one. -->

### 3. Connect Register and Login to the API

`handleRegister` and `handleLogin` in `src/components/App/App.jsx` currently only show a "validated" message.

<!-- - [DB] **Register:** send the form's values to `POST /api/auth/register`. The input names already match what the API expects (`firstName`, `lastName`, `platform`, `email`, `password`), so `Object.fromEntries(new FormData(event.target))` gives you the request body. -->
<!-- - [DB] **Login:** send the form's values to `POST /api/auth/login`. The email input is named `name`, and the API accepts that as it is, so no renaming is needed. -->
<!-- - [DB] Both respond with `{ token, user }`. Keep both in state and save the token in `localStorage`. -->

<!-- - [DB] Show the API's `error.message` when a request fails. The ones you will meet most: `INVALID_CREDENTIALS` (wrong email or password), `ACCOUNT_EXISTS` (email already registered), `WEAK_PASSWORD`, and `RATE_LIMITED` (too many attempts). -->

### 4. Stay signed in, sign out, and move between pages

<!-- - [DB] When the app loads with a saved token, call `GET /api/auth/me` to get the user back. If it answers `401`, the token has expired: remove it and show Login. -->
<!-- - [DB] Add sign out: remove the token and user, and return to Login. There is no logout route to call. -->
<!-- - [DB] Add [React Router](https://reactrouter.com/) (`npm install react-router-dom`) to replace the `currentPage` state. Suggested routes: `/login`, `/register`, `/` (feed), `/games`, `/profile`, `/users/:userId`. -->
<!-- - [DB] Send signed-out visitors to `/login` when they open a page that needs an account. -->

## Screens

### 5. Header and Footer

Files: `src/components/Header/`, `src/components/Footer/` (both empty).

<!-- - [DB] Header: the GameSphere name, links to Feed, Games, and Profile, the signed-in user's name, and a sign-out button. -->

<!-- - [2 DB] Footer: the project name and the four contributors. -->

<!-- - [3 DB] Show both on every page except Login and Register. -->

### 6. Game catalog: GameList and GameCard

Files: `src/components/GameList/`, `src/components/GameCard/` (both empty).

<!-- - [4 AA] GameCard shows one game: cover image (`coverUrl`), `title`, `platforms`, and `genres`. Some games have no cover, so give the card a placeholder. -->
<!-- - [5 AA] GameList loads `GET /api/games` and renders a GameCard for each game in `games`. -->
<!-- - [6 AA] Add a search box (`?q=zelda`) and a platform filter (`?platform=PC`). The platform values are the same five as on the Register form. -->
<!-- - [7 AA] Add paging with `?page=2&limit=20`. The response includes `pagination: { page, limit, total }`. -->
<!-- - [8 AA] Add two buttons to each card:
  - "Add to library" calls `POST /api/me/games` with `{ gameId, status }`, where status is `next`, `playing`, or `completed`.
  - "Add to wishlist" calls `POST /api/me/wishlist` with `{ gameId }`.
  - Both answer `409 CONFLICT` if the game is already there. Show that as "already added", not as a failure. -->

### 7. Profile

File: `src/components/Profile/` (empty).

<!-- - [9 DB] Show the signed-in user's name, username, and platform. -->

<!-- - [10 DB] **Library:** load `GET /api/me/games` and show three groups by `status`: Completed, Playing, and Next to Play. Each entry holds the full game under `game`. -->

<!-- - [11 DB] Let the user move a game between groups with `PATCH /api/me/games/:entryId` and `{ status }`, and remove it with `DELETE /api/me/games/:entryId`. Note that `:entryId` is the entry's `_id`, not the game's.  NEEDS TESTING-->

<!-- - [12 DB] **Wishlist:** load `GET /api/me/wishlist`, with a remove button calling `DELETE /api/me/wishlist/:itemId`. -->

<!-- - [13 DB] **Edit profile:** a form that sends any of `firstName`, `lastName`, `platform`, `username` to `PATCH /api/users/me`. -->

<!-- - [14 DB] **Other people's profiles** (`/users/:userId`): load `GET /api/users/:userId` and their posts from `GET /api/posts/user/:userId`. Add a Follow button (`POST /api/users/:userId/follow`) that becomes Unfollow (`DELETE` on the same path). To know which to show, check whether the user appears in `GET /api/users/<your id>/following`. -->

### 8. Feed

File: `src/components/Feed/` (empty).

<!-- - [15 AA] Load `GET /api/posts/feed` and show each post's `content`, its author's name, and the date. Posts are already sorted newest first and include `author` and, when linked to a game, `game` (`title` and `coverUrl`). -->
<!-- - [16 AA] Add a "new post" box that calls `POST /api/posts` with `{ content }` (1 to 2000 characters) and, optionally, a `gameId`. Put the new post at the top of the list without reloading the page. -->
<!-- - [17 AA] Let authors edit (`PATCH /api/posts/:postId`) and delete (`DELETE /api/posts/:postId`) their own posts. Compare `post.author._id` with the signed-in user's `_id` to decide whether to show the buttons. -->
<!-- - [18 AA] Make each author's name a link to `/users/:userId`. -->
<!-- - [19 AA] A brand-new account follows nobody, so its feed holds only its own posts. Show a friendly message for an empty feed. -->

### 9. NewsPanel

File: `src/components/NewsPanel/` (empty).

<!-- - [20 DB] Load `GET /api/news`. It needs no token, so it works for signed-out visitors too. -->

<!-- - [21 DB] Each item in `items` has `title`, `url`, and `source` (PlayStation Blog, Xbox Wire, or Steam). `summary`, `imageUrl`, and `publishedAt` are present on most items but not all, so handle them being missing. -->

<!-- - [22 DB] Show each as a link that opens in a new tab (`target="_blank" rel="noreferrer"`). -->

<!-- - [23 DB] Place the panel beside the feed on wide screens and below it on phones. -->
<!-- - [24 DB] If the request fails, show "News is unavailable right now" in the panel and leave the rest of the page working. -->

## Finishing touches

### 10. Loading, errors, and layout

<!-- - [ 25 AA] Show a loading state while each list is being fetched. -->
<!-- - [ 26 AA] Check every page at phone width (about 375px). -->
<!-- - [27 AA] Run `npm run lint` and fix what it reports. -->
<!-- - [28 AA] Remove the unused Vite starter files in `src/assets/` (`react.svg`, `vite.svg`) if nothing imports them. -->

### 11. Get ready for deployment

<!-- - [ 29 AA] Run `npm run build` and confirm it finishes without errors. -->

- [30 DB] Tell the backend pair the URL the client will be deployed at. We have to add it to the API's allowed origins, or the browser will block its requests. (Complete last)

## Extra features & polish (Round 2)

### 12. Discovery, Search, and Game Details

<!-- - [31 DB] **User search / "Find Gamers" page** (`/users` or a search bar in the Header): call `GET /api/users?q=<query>&page=1&limit=20` so users can discover and follow other players instead of only clicking names in the feed. Link each result to `/users/:userId`. -->

0

- [32 AA] **Genre filter & sort controls on GameList:** load genre options from `GET /api/games/genres` into a dropdown (`?genre=`) and add a sort selector (`?sort=popular`, `newest`, `title`) alongside the existing search and platform filters.
<!-- - [33 DB] **Game detail page or modal** (`/games/:gameId`): clicking a `GameCard` opens a detail view loaded from `GET /api/games/:gameId`, showing the full `description`, `releaseDate`, `totalRating`, `totalRatingCount`, `igdbUrl` link, and library/wishlist actions. -->
- [34 AA] **"Add a game" modal/form on `/games`:** let signed-in users submit a missing game to the catalog via `POST /api/games` (`title`, `platforms`, `genres`, `description`, `coverUrl`, `releaseDate`) and handle `INVALID_COVER_URL` / `INVALID_PLATFORMS` errors inline.

### 13. Library & Profile Enhancements

<!-- - [35 DB] **Library ratings and notes:** on `Profile`, let users rate (`1`–`10`) and write personal `notes` on any library entry via `PATCH /api/me/games/:entryId`, with a clear button that sends `null` (`{ rating: null }` / `{ notes: null }`). -->

<!-- - [36 DB] **Library timestamps & stats:** display `startedAt` and `completedAt` on library cards (automatically set when status changes to `playing` or `completed`), plus a summary bar showing counts for Completed, Playing, and Next to Play. -->

- [37 AA] **Followers / Following lists on Profile & UserProfile:** show follower and following counts on profile pages and open a modal/drawer listing `GET /api/users/:userId/followers` and `GET /api/users/:userId/following` with links to each user's `/users/:userId` page.
<!-- - [38 DB] **Sync updated profile in App state:** when `PATCH /api/users/me` succeeds in `Profile.jsx`, update the top-level `user` state in `App.jsx` (instead of using `alert()`) so the Header and Profile immediately reflect the new name/username/platform. -->

### 14. Social & Account Management

- [39 AA] **Single post view** (`/posts/:postId`): add a route that loads `GET /api/posts/:postId` so posts can be linked/shared directly, with graceful `404` handling if a post was deleted.
<!-- - [40 DB] **Link a game when creating or editing a post:** in `Feed`, add an optional game picker (searching `GET /api/games?q=...`) to `POST /api/posts` and `PATCH /api/posts/:postId`, plus a "Remove game" option (`{ gameId: null }`). -->
- [41 AA] **Delete account flow:** in `Profile` settings, add a "Delete Account" button with a confirmation modal that calls `DELETE /api/users/me`, clears `localStorage`, resets `user` state, and redirects to `/login`.

### 15. UX Polish & Accessibility

<!-- - [42 DB] **Replace `alert()` calls with inline UI feedback:** replace browser `alert()` dialogs in `Profile.jsx` (and any other components) with styled success/error banners or toast notifications. -->

- [43 AA] **404 Not Found page:** add a catch-all `*` route in React Router so unknown URLs show a clean "Page not found" screen with a link back to `/`.
- [44 DB AA ] **Keyboard & screen-reader accessibility pass:** ensure all modals/dropdowns can be closed with `Escape`, icon-only buttons have `aria-label`, images have descriptive `alt` text, and form errors are announced cleanly.

### 16. Community & Personalized Features (Round 3)

- [45 AA] **Post Likes & Comments:** add a Like button (`POST`/`DELETE /api/posts/:postId/like`) showing `likeCount` and `likedByMe`, plus expandable comments (`GET`/`POST`/`DELETE /api/posts/:postId/comments`) on each post card.
- [46 AA] **Discover Feed tab on `/`:** add a "Following" vs "Discover" toggle in `Feed.jsx` using `GET /api/posts/discover` so new users see community posts right away.
- [47 DB] **Public Libraries & Stats on `/users/:userId`:** display `GET /api/users/:userId/stats` (Completed, Playing, Next, Average Rating, Followers, Following) and their public library from `GET /api/users/:userId/games`.
- [48 AA] **"Move to Library" button on Wishlist:** on `Profile.jsx`, add a "Move to Library" button on each wishlist item calling `POST /api/me/wishlist/:itemId/move-to-library`.
- [49 AA] **"Recommended for You" shelf on `/games`:** load `GET /api/me/recommendations` for signed-in users and show personalized picks above the catalog.
- [50 DB] **Community Reviews on Game Detail (`/games/:gameId`):** show GameSphere's community average rating and player notes from `GET /api/games/:gameId/reviews`.
- [51 DB] **Change Password form in Profile settings:** add a password update form calling `PATCH /api/auth/password` (`currentPassword`, `newPassword`).

### 17. UI & Visual Polish Bugs (from QA Review) (Finish all tasks first :D)

- [52] **Fix low-contrast default blue links on dark cards:** style game title links on `GameCard` and `"Read More"` links in `NewsPanel` with a high-contrast light/purple color instead of default browser blue.
- [53] **Auto-dismiss or make the `"Welcome back!"` banner closable:** currently it stays fixed at the bottom center across all pages and overlaps the Footer contributor names. Auto-hide it after ~3–4 seconds and/or add a close (`×`) button.
- [54] **Match `FindGamers` search bar to the dark theme:** restyle the white input (where `"Search by name or username"` gets truncated) and blue button to match the dark input + purple button styling used on `GameList`.
- [55] **Remove duplicate game title on `Profile` library entries:** each library item currently renders the game title twice (once above the `Completed:` date and again right below it). Keep only one title per card.
- [56] **Style `Profile` page, stats bar, and library cards to match the dark theme:** add proper page container/padding, switch the bright white stats bar and raw browser buttons/selects/textarea (`Edit Profile`, `Clear Rating`, `Clear Notes`, `Remove`) to the dark card + purple accent theme, and display library entries in a responsive grid like `GameList`.
- [57] **Match `NewsPanel` cards to the dark slate card theme:** give the standalone `/news` page a centered max-width container and update the pure-black thin-bordered news cards to match the dark card surface/border styling used on `Feed` and `GameList`.
