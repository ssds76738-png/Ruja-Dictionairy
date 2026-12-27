RUJA DICTIONARY — SHARED DATABASE VERSION

This version uses PostgreSQL so dictionary entries are shared by every visitor and survive deploys/restarts.

RENDER SETUP
1. Create a PostgreSQL database in the Render dashboard.
2. Open the database page and copy its Internal Database URL (use External URL only if your web service is not on Render).
3. Open your Ruja Web Service -> Environment.
4. Add DATABASE_URL with the database URL you copied.
5. Add RUJA_ADMIN_PASSCODE with your desired admin passcode (currently 4413).
6. Save changes and deploy.

BUILD COMMAND: npm install
START COMMAND: npm start
RUNTIME: Node

HOW IT WORKS
- The server creates the ruja_words table automatically.
- On the first start with an empty database, it inserts 270 starter vocabulary entries.
- Everyone loads words from GET /api/words.
- Admin additions are saved through the server to PostgreSQL.
- The admin passcode is only stored as a Render environment variable, not in browser JavaScript.
- Admin login is validated server-side. The browser holds the passcode only for the current open admin session.

IMPORTANT
- Do not commit your DATABASE_URL or passcode into GitHub.
- Keep the same PostgreSQL database attached to the service across deployments.
- This version's shared dictionary persists in PostgreSQL. Browser localStorage is no longer used for dictionary entries.


TRANSLATOR UPDATE
- The header now has a Translator button beside Admin Panel.
- It automatically detects whether the input matches Ruja or English dictionary entries.
- It translates single words and multi-word text using the shared PostgreSQL dictionary.
- Unknown words are left unchanged and listed so they can be added by an admin.
- The translator uses the dictionary; it does not invent translations for words that are not in the database.
- This package includes the expanded vocabulary seeder. Existing database rows are preserved; new words are added on startup.
